import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/, 'Use an isolated uptab.test site')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
const board = JSON.parse(await readFile(new URL('../../frontend/tests/fixtures/board.json', import.meta.url), 'utf8'))
const reportPath = process.env.UPTAB_TEST_REPORT_PATH || fileURLToPath(new URL('../../docs/phase2-browser-results.json', import.meta.url))
const report = { date: '2026-10-30', checks: [] }
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.UPTAB_TEST_BROWSER || undefined,
  args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1, MAP *.uptab.test 127.0.0.1', '--no-proxy-server'],
})
report.browser = browser.version()
const routePath = (value) => {
  const url = new URL(value)
  return url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, '')
}
const noteRoute = (url) => /^\/uptab\/v1\/notes\/\d+$/.test(routePath(url))
const content = ({ exported_at, ...data }) => data
const forwardingErrors = []

async function bounded(promise, label) {
  let timer
  try {
    return await Promise.race([promise, new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(label)), 15000)
    })])
  } finally { clearTimeout(timer) }
}

// Playwright's Node request client does not inherit Chromium's host resolver rules.
// Keep the original Host/cookie headers while connecting only to the isolated loopback server.
async function forward(route) {
  const original = new URL(route.request().url())
  const target = new URL(original)
  target.hostname = '127.0.0.1'
  try {
    return await route.fetch({ url: target.href, headers: { ...await route.request().allHeaders(), host: original.host },
      maxRedirects: 0, timeout: 10000 })
  } catch (error) {
    forwardingErrors.push(String(error.message).split('\n')[0])
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({
      code: 'test_forwarding_failed', message: 'Test request forwarding failed', data: { status: 500, outcome: 'unknown' },
    }) })
    return null
  }
}

async function openSettings(page, section = '数据管理') {
  await page.goto(fixture.pageUrl + '&uptab=dock')
  await page.locator('.panel .side__item').filter({ hasText: section }).click()
}

async function exportBoard(page) {
  await openSettings(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出为 JSON', exact: true }).click()
  const file = await download
  const result = JSON.parse(await readFile(await file.path(), 'utf8'))
  await page.locator('.panel .body__close').click()
  return result
}

async function submitImport(page, data) {
  await page.locator('.data input[accept="application/json,.json"]').setInputFiles({
    name: 'phase2-board.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.locator('.dlg').getByRole('button', { name: '导入', exact: true }).click()
}

async function openNote(page, pageTitle = '工作') {
  await page.goto(fixture.pageUrl)
  await page.locator('.tabs__item').filter({ has: page.locator('.tabs__text').filter({ hasText: new RegExp('^' + pageTitle + '$') }) }).click()
  const widget = page.locator('.wtile').filter({ hasText: '项目笔记' })
  await widget.getByRole('button', { name: '笔记', exact: true }).click()
  await widget.locator('.note-row__title').filter({ hasText: '项目说明' }).click()
  await page.locator('.pad textarea').waitFor()
  return widget
}

async function noteFailure(page, mode) {
  const widget = await openNote(page)
  let attempts = 0
  if (mode === 'guest') await page.evaluate(() => { window.__uptabBlockStorage = true })
  else await page.route(noteRoute, (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    attempts++
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({
      code: 'uptab_write_failed', message: '测试写入失败', data: { status: 500, outcome: 'failed' },
    }) })
  })
  const draft = mode + ' 必须保留的草稿'
  await page.locator('.pad textarea').fill(draft)
  await page.locator('.pad__foot .primary').click()
  await page.locator('.sync').waitFor()
  assert.match(await page.locator('.pad__hint').innerText(), /有改动还没保存/)
  await page.locator('.pad .side__tabs').getByRole('button', { name: '待办', exact: true }).click()
  await page.locator('.pad .side__tabs').getByRole('button', { name: '笔记', exact: true }).click()
  assert.equal(await page.locator('.pad textarea').inputValue(), draft)
  await page.locator('.pad__close').click()
  await widget.locator('.note-row__title').filter({ hasText: '项目说明' }).click()
  assert.equal(await page.locator('.pad textarea').inputValue(), draft)
  const latest = draft + '，随后继续修改'
  await page.locator('.pad textarea').fill(latest)
  if (mode === 'guest') await page.evaluate(() => { window.__uptabBlockStorage = false })
  else { await page.unroute(noteRoute); assert.equal(attempts, 1) }
  await page.locator('.pad__foot .primary').click()
  await page.waitForFunction(() => !document.querySelector('.pad__hint').textContent.includes('有改动还没保存'))
  await page.locator('.sync').waitFor({ state: 'hidden' })
  await page.locator('.pad__close').click()
  const exported = await exportBoard(page)
  assert.equal(exported.notes.find((one) => one.title === '项目说明').content, latest)
  report.checks.push(`${mode}: failed note save retains dirty draft across note/window switches; latest save clears obsolete retry and persists after reload`)
}

async function invalidImport(page, mode) {
  const before = await exportBoard(page)
  const invalid = structuredClone(before)
  invalid.items.find((one) => one.parent_index >= 0).parent_index = 99999
  await openSettings(page)
  await submitImport(page, invalid)
  await page.locator('.sync').waitFor()
  assert.equal(await page.locator('.sync__retry').isDisabled(), true)
  assert.deepEqual(content(await exportBoard(page)), content(before))
  report.checks.push(`${mode}: invalid import is rejected, original pages/items/notes preserved, automatic retry disabled`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await context.addInitScript(({site,ids})=>{if(location.origin!==site)return;try{for(const id of ['guest',...ids.map(id=>'user:'+id)])localStorage.setItem(`${location.origin}:${id}:onboarding:v1`,'seen')}catch(e){}},{site,ids:[fixture.userId,fixture.second?.userId].filter(Boolean)})
  await context.route('**/*', (route) => {
    const hostname = new URL(route.request().url()).hostname
    return hostname === 'uptab.test' || hostname.endsWith('.uptab.test') ? route.continue() : route.abort()
  })
  await context.addInitScript(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (window.__uptabBlockStorage && key === 'uptab.guest.data') throw new DOMException('Storage full', 'QuotaExceededError')
      return original.call(this, key, value)
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await openSettings(page)
  await submitImport(page, board)
  await page.locator('.toast').filter({ hasText: '已导入 2 页' }).waitFor()
  await noteFailure(page, 'guest')
  await invalidImport(page, 'guest')

  const beforeStorageFailure = await exportBoard(page)
  const replacement = structuredClone(board)
  replacement.pages[0].title = '未保存的覆盖导入'
  await openSettings(page)
  const stored = await page.evaluate(() => localStorage.getItem('uptab.guest.data'))
  await page.evaluate(() => { window.__uptabBlockStorage = true })
  await submitImport(page, replacement)
  await page.locator('.sync').waitFor()
  assert.equal(await page.locator('.sync__retry').isDisabled(), true)
  assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), stored)
  assert.equal(await page.locator('.tabs__item').filter({ hasText: '未保存的覆盖导入' }).count(), 0)
  await page.evaluate(() => { window.__uptabBlockStorage = false })
  assert.deepEqual(content(await exportBoard(page)), content(beforeStorageFailure))
  report.checks.push('guest: localStorage quota failure during replacement import leaves both visible board and persisted data intact')

  await page.goto(site + '/wp-login.php?redirect_to=' + encodeURIComponent(fixture.pageUrl))
  await page.locator('#user_login').fill(fixture.login)
  await page.locator('#user_pass').fill(fixture.password)
  await page.locator('#wp-submit').click()
  await page.waitForURL((url) => !url.pathname.endsWith('/wp-login.php'))
  await openSettings(page)
  await submitImport(page, board)
  await page.locator('.toast').filter({ hasText: '已导入 2 页' }).waitFor()
  await noteFailure(page, 'logged-in')
  await invalidImport(page, 'logged-in')

  await openSettings(page, '图标设置')
  const size = page.locator('.icon-settings .field').filter({ hasText: '图标大小' }).locator('.num')
  let releaseFirst
  let receivedFirst
  let settingsRequests = 0
  const firstReceived = new Promise((resolve) => { receivedFirst = resolve })
  const heldResponse = new Promise((resolve) => { releaseFirst = resolve })
  const settingsRoute = (url) => routePath(url) === '/uptab/v1/settings'
  await page.route(settingsRoute, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    settingsRequests++
    const response = await forward(route)
    if (!response) { receivedFirst(); return }
    if (settingsRequests === 1) { receivedFirst(); await heldResponse }
    await route.fulfill({ response })
  })
  await size.fill('76')
  await size.dispatchEvent('change')
  await bounded(firstReceived, 'First settings response did not reach the test proxy')
  await size.fill('94')
  await size.dispatchEvent('change')
  const latestSaved = page.waitForResponse((response) => settingsRoute(response.url()) &&
    response.request().method() === 'POST' && response.request().postDataJSON().icon_size === 94)
  releaseFirst()
  assert.equal((await latestSaved).status(), 200)
  assert.equal(await size.inputValue(), '94')
  await page.unroute(settingsRoute)
  await openSettings(page, '图标设置')
  assert.equal(await size.inputValue(), '94')
  assert.equal(settingsRequests, 2)
  report.checks.push('logged-in: delayed settings response cannot overwrite newer input; final value persists after reload')

  await page.goto(fixture.pageUrl)
  await page.locator('.grid__add-block').click()
  await page.locator('.market').getByRole('button', { name: '自定义网站', exact: true }).click()
  await page.locator('.custom').getByPlaceholder('https://', { exact: true }).fill('https://example.org/phase2-unknown')
  await page.locator('.custom').getByPlaceholder('显示在图标下方').fill('响应丢失只创建一次')
  const createRoute = (url) => routePath(url) === '/uptab/v1/items'
  let created = 0
  let createStatus
  await page.route(createRoute, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    created++
    const response = await forward(route)
    if (!response) return
    createStatus = response.status()
    await route.abort('failed')
  })
  await page.locator('.custom .primary').click()
  await page.locator('.sync').waitFor()
  assert.equal(createStatus, 200)
  assert.equal(await page.locator('.sync__retry').isDisabled(), true)
  await page.locator('.custom .primary').click()
  await page.waitForFunction(() => !document.querySelector('.custom .primary').disabled)
  assert.equal(created, 1)
  await page.unroute(createRoute)
  assert.equal((await exportBoard(page)).items.filter((one) => one.title === '响应丢失只创建一次').length, 1)
  report.checks.push('logged-in: committed create with lost response blocks queue and repeated submission; reload finds exactly one bookmark')

  await openSettings(page)
  const importRoute = (url) => routePath(url) === '/uptab/v1/data/import'
  let imports = 0
  let importStatus
  await page.route(importRoute, async (route) => {
    imports++
    const response = await forward(route)
    if (!response) return
    importStatus = response.status()
    await route.abort('failed')
  })
  const imported = structuredClone(board)
  imported.pages[0].title = '阶段2替换'
  await submitImport(page, imported)
  await page.locator('.sync').waitFor()
  assert.equal(importStatus, 200)
  assert.equal(await page.locator('.sync__retry').isDisabled(), true)
  assert.equal(imports, 1)
  await page.unroute(importRoute)
  const restored = await exportBoard(page)
  assert.equal(restored.pages[0].title, '阶段2替换')
  assert.equal(restored.items.length, board.items.length)
  assert.equal(restored.notes.length, board.notes.length)
  report.checks.push('logged-in: committed import with lost response requires review; queue never replays replacement and reload shows committed data')

  await openNote(page, '阶段2替换')
  await context.clearCookies()
  let expiredAttempts = 0
  page.on('request', (request) => { if (noteRoute(request.url()) && request.method() === 'POST') expiredAttempts++ })
  await page.locator('.pad textarea').fill('登录过期后仍保留的草稿')
  await page.locator('.pad__foot .primary').click()
  await page.locator('.sync').filter({ hasText: '登录已失效' }).waitFor()
  assert.equal(await page.locator('.sync__retry').isDisabled(), true)
  await page.locator('.pad__foot .primary').click()
  assert.equal(expiredAttempts, 1)
  assert.equal(await page.locator('.pad textarea').inputValue(), '登录过期后仍保留的草稿')
  assert.match(await page.locator('.pad__hint').innerText(), /有改动还没保存/)
  report.checks.push('logged-in: real cookie expiry preserves unsaved draft and stops authentication failures from looping as network retries')
  assert.deepEqual(forwardingErrors, [])
  assert.deepEqual(pageErrors, [])
  await context.close()
  report.status = 'passed'
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ ...report, reportPath }, null, 2))
} catch (error) {
  report.status = 'failed'
  report.error = String(error.message).split('\n')[0]
  report.location = String(error.stack || '').split('\n').filter((line) => /phase2\.mjs:\d+/.test(line)).slice(0, 3)
  report.locator = String(error.message).split('\n').filter((line) => /waiting for (locator|getByRole)|intercepts pointer events/.test(line)).slice(0, 3)
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  throw new Error(report.error)
} finally {
  await browser.close()
}
