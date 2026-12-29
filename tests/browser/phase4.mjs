import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/, 'Use the isolated test site')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
assert.equal(new URL(fixture.pageUrl).origin, site)
assert.ok(fixture.second, 'Regenerate the fixture with prepare.php')
const board = JSON.parse(await readFile(new URL('../../frontend/tests/fixtures/board.json', import.meta.url), 'utf8'))
const reportPath = process.env.UPTAB_TEST_REPORT_PATH || fileURLToPath(new URL('../../docs/phase4-browser-results.json', import.meta.url))
const report = { date: '2026-10-30', versions: { ...fixture.versions, node: process.versions.node }, checks: [], routes: [] }
const browser = await chromium.launch({ headless: true, executablePath: process.env.UPTAB_TEST_BROWSER || undefined,
  args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1, MAP *.uptab.test 127.0.0.1', '--no-proxy-server'] })
report.versions.chromium = browser.version()
const pageErrors = []
const routePath = (value) => {
  const url = new URL(value)
  return url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, '')
}
const tab = (page, title) => page.locator('.tabs__item').filter({ has: page.locator('.tabs__text').filter({ hasText: new RegExp('^' + title + '$') }) })
const tile = (page, title) => page.locator('.grid').getByTitle(title, { exact: true }).filter({ has: page.locator('.tile__block') })
const content = ({ exported_at, ...data }) => data
const check = (label) => { report.checks.push(label); console.log('PASS ' + label) }

async function contextFor(mode) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await context.addInitScript(({site,ids})=>{if(location.origin!==site)return;try{for(const id of ['guest',...ids.map(id=>'user:'+id)])localStorage.setItem(`${location.origin}:${id}:onboarding:v1`,'seen')}catch(e){}},{site,ids:[fixture.userId,fixture.second?.userId].filter(Boolean)})
  await context.route('**/*', (route) => new URL(route.request().url()).origin === site ? route.continue() : route.abort())
  await context.addInitScript((restMode) => {
    // Exercise each address form against the server; this is not a mocked response.
    if(location.hostname!=='uptab.test')return
    sessionStorage.setItem('uptab.restMode', restMode === 'query' ? 'query' : 'pretty')
    let config
    Object.defineProperty(window, 'uptabConfig', { configurable: true, get: () => config, set: (value) => {
      for (const [key, route] of Object.entries(value.routes || {})) {
        const url = new URL(route, location.href)
        const path = url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, '')
        if (restMode === 'query') { url.pathname = '/index.php'; url.searchParams.set('rest_route', path) }
        else { url.pathname = '/wp-json' + path; url.searchParams.delete('rest_route') }
        value.routes[key] = url.href
      }
      config = value
    } })
  }, mode)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => pageErrors.push(error.message))
  return { context, page }
}

async function login(page, account) {
  await page.goto(site + '/wp-login.php?redirect_to=' + encodeURIComponent(fixture.pageUrl))
  await page.locator('#user_login').fill(account.login)
  await page.locator('#user_pass').fill(account.password)
  await page.locator('#wp-submit').click()
  await page.waitForURL((url) => !url.pathname.endsWith('/wp-login.php'))
  await page.goto(fixture.pageUrl)
  await page.waitForFunction(() => window.uptabConfig?.guest === false && document.querySelector('.tabs__item'))
}

async function dataSettings(page) {
  await page.goto(fixture.pageUrl + '&uptab=dock')
  await page.locator('.panel .side__item').filter({ hasText: '数据管理' }).click()
}

async function importBoard(page, data = board) {
  await dataSettings(page)
  await page.locator('.data input[accept="application/json,.json"]').setInputFiles({ name: 'phase4.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
  await page.locator('.dlg').getByRole('button', { name: '导入', exact: true }).click()
  await page.locator('.toast').filter({ hasText: '已导入 2 页' }).waitFor()
  await page.locator('.panel .body__close').click()
  await tab(page, data.pages[0].title).click()
}

async function exportBoard(page) {
  // Navigating first ensures every assertion checks persisted data after a fresh boot.
  await dataSettings(page)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出为 JSON', exact: true }).click()
  const file = await pending
  const data = JSON.parse(await readFile(await file.path(), 'utf8'))
  await page.locator('.panel .body__close').click()
  return data
}

async function menu(page, target, action) {
  await target.click({ button: 'right', position: { x: 8, y: 8 } })
  await page.locator('.ctx').getByRole('button', { name: action, exact: true }).click()
}

async function createBookmark(page, title) {
  await page.locator('.grid__add-block').click()
  await page.locator('.market__nav-item').filter({ hasText: '自定义网站' }).click()
  await page.locator('.market').getByPlaceholder('https://', { exact: true }).fill('https://example.org/' + encodeURIComponent(title))
  await page.locator('.market').getByPlaceholder('显示在图标下方').fill(title)
  await page.locator('.market').getByRole('button', { name: '保存', exact: true }).click()
  await tile(page, title).waitFor()
}

async function dragTo(page, source, target, ratio = { x: 0.5, y: 0.5 }) {
  await source.scrollIntoViewIfNeeded()
  const a = await source.boundingBox()
  const b = await target.boundingBox()
  assert.ok(a && b, 'Drag endpoints must be visible')
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 })
  await page.locator('body.ut-dragging').waitFor()
  await page.mouse.move(b.x + b.width * ratio.x, b.y + b.height * ratio.y, { steps: 14 })
  await page.mouse.up()
  await page.locator('body.ut-dragging').waitFor({ state: 'hidden' })
}

async function operations(page, label) {
  await importBoard(page)
  await page.locator('.tabs__add').click()
  await page.getByPlaceholder('分类名称').fill('验收页')
  await page.locator('.dialog').getByRole('button', { name: '确定', exact: true }).click()
  await tab(page, '验收页').waitFor()
  await menu(page, tab(page, '验收页'), '编辑分类')
  await page.getByPlaceholder('分类名称').fill('验收改名')
  await page.locator('.dialog').getByRole('button', { name: '确定', exact: true }).click()
  await tab(page, '验收改名').waitFor()
  assert.ok((await exportBoard(page)).pages.some((one) => one.title === '验收改名'))
  await menu(page, tab(page, '验收改名'), '删除')
  await page.locator('.dlg').getByRole('button', { name: '删除', exact: true }).click()
  await tab(page, '验收改名').waitFor({ state: 'hidden' })
  assert.equal((await exportBoard(page)).pages.length, 2)
  check(label + ': page create, rename and delete persist after reload')

  await tab(page, '工作').click()
  await createBookmark(page, '验收 A')
  await createBookmark(page, '验收 B')
  await menu(page, tile(page, '验收 A'), '编辑')
  await page.locator('.dlg').getByPlaceholder('显示在图标下方').fill('验收 A 改名')
  await page.locator('.dlg').getByRole('button', { name: '保存', exact: true }).click()
  await tile(page, '验收 A 改名').waitFor()
  let data = await exportBoard(page)
  assert.equal(data.items.filter((one) => one.title === '验收 A 改名').length, 1)
  check(label + ': custom bookmark creation and editing persist')

  await tab(page, '工作').click()
  await dragTo(page, tile(page, '验收 B'), tile(page, '验收 A 改名'), { x: 0.5, y: 0.1 })
  await page.waitForFunction(() => {
    const names = [...document.querySelectorAll('.grid .tile__label')].map((node) => node.textContent)
    return names.indexOf('验收 B') < names.indexOf('验收 A 改名')
  })
  data = await exportBoard(page)
  assert.ok(data.items.find((one) => one.title === '验收 B').sort_order < data.items.find((one) => one.title === '验收 A 改名').sort_order)
  await tab(page, '工作').click()
  await dragTo(page, tile(page, '验收 A 改名'), page.locator('[data-drop-kind="dock"]'))
  await page.locator('.uptab-dock').getByTitle('验收 A 改名', { exact: true }).waitFor()
  data = await exportBoard(page)
  assert.deepEqual(data.items.filter((one) => one.title === '验收 A 改名').map((one) => one.zone).sort(), ['dock', 'grid'])
  check(label + ': pointer reorder and Dock copy preserve order and original bookmark after reload')

  await tab(page, '工作').click()
  await dragTo(page, tile(page, '验收 B'), tile(page, '验收 A 改名'))
  await tile(page, '验收 B').waitFor({ state: 'hidden' })
  data = await exportBoard(page)
  const child = data.items.find((one) => one.title === '验收 B')
  assert.ok(child.parent_index >= 0)
  const folderTitle = data.items[child.parent_index].title
  assert.equal(data.items[child.parent_index].kind, 'folder')
  await tab(page, '工作').click()
  const folderBox = page.locator('.grid').getByTitle(folderTitle, { exact: true })
  await folderBox.waitFor()
  await dragTo(page, folderBox, tab(page, '生活'))
  await folderBox.waitFor({ state: 'hidden' })
  data = await exportBoard(page)
  const moved = data.items.find((one) => one.title === '验收 B')
  assert.equal(data.pages[moved.page_index].title, '生活')
  assert.equal(data.items[moved.parent_index].page_index, moved.page_index)
  await tab(page, '生活').click()
  await folderBox.click()
  await page.locator('.fpanel__item').filter({ hasText: '验收 B' }).waitFor()
  await page.keyboard.press('Escape')
  await menu(page, folderBox, '解散')
  await tile(page, '验收 B').waitFor()
  data = await exportBoard(page)
  assert.equal(data.items.find((one) => one.title === '验收 B').parent_index, -1)
  assert.equal(data.items.filter((one) => one.kind === 'folder').length, 1)
  check(label + ': pointer merge, folder move with children, open and dissolve preserve relationships')

  await tab(page, '生活').click()
  await menu(page, tile(page, '验收 B'), '删除')
  await tile(page, '验收 B').waitFor({ state: 'hidden' })
  await page.locator('.bar__btn').click()
  await tile(page, '验收 B').waitFor()
  assert.equal((await exportBoard(page)).items.filter((one) => one.title === '验收 B').length, 1)
  const before = content(await exportBoard(page))
  await importBoard(page, before)
  assert.deepEqual(content(await exportBoard(page)), before)
  check(label + ': bookmark delete/undo and export/import round trip preserve saved board')
}

async function offlineNote(page, context, mode, label) {
  await tab(page, '工作').click()
  await page.locator('.wtile').filter({ hasText: '项目笔记' }).locator('.note-row__title').filter({ hasText: '项目说明' }).click()
  const draft = label + ' 离线编辑正文'
  await page.locator('.pad textarea').fill(draft)
  await context.setOffline(true)
  try {
    await page.locator('.pad__foot .primary').click()
    if (mode === 'guest') {
      await page.waitForFunction(() => !document.querySelector('.pad__hint').textContent.includes('有改动还没保存'))
      assert.equal(await page.locator('.sync').count(), 0)
    } else {
      await page.locator('.sync').waitFor()
      assert.match(await page.locator('.pad__hint').innerText(), /有改动还没保存/)
      assert.equal(await page.locator('.pad textarea').inputValue(), draft)
      assert.equal(await page.locator('.sync__retry').isEnabled(), true)
    }
  } finally { await context.setOffline(false) }
  await page.locator('.pad__close').click()
  if (mode !== 'guest') {
    await page.locator('.sync__retry').click()
    await page.locator('.sync').waitFor({ state: 'hidden' })
  }
  assert.equal((await exportBoard(page)).notes.find((one) => one.title === '项目说明').content, draft)
  check(label + (mode === 'guest' ? ': offline note save persists locally' : ': real offline failure preserves draft; online retry persists without false success'))
}

async function rest(page, path, method = 'GET', body) {
  return page.evaluate(async ({ path, method, body }) => {
    const query = sessionStorage.getItem('uptab.restMode') === 'query'
    const url = query ? '/index.php?rest_route=' + encodeURIComponent(path) : '/wp-json' + path
    const response = await fetch(url, { method, headers: { 'X-WP-Nonce': window.uptabConfig.nonce, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: response.status, data: await response.json() }
  }, { path, method, body })
}

async function accountIsolation(page, context, label) {
  const before = content(await exportBoard(page))
  const own = (await rest(page, '/uptab/v1/bootstrap')).data
  const noteWidget = own.items.find((one) => one.payload?.widget_type === 'note')
  // IDs are kept in memory; reports never contain credentials or nonces.
  const notes = await page.evaluate(async (itemId) => {
    const url = new URL(window.uptabConfig.routes.notes)
    url.searchParams.set('item_id', itemId)
    const response = await fetch(url, { headers: { 'X-WP-Nonce': window.uptabConfig.nonce } })
    return response.json()
  }, noteWidget.id)
  await context.clearCookies()
  await login(page, fixture.second)
  await tab(page, '账号 B 专用').waitFor()
  const secondBefore = content(await exportBoard(page))
  for (const [path, method, body] of [
    [`/uptab/v1/items/${own.items[0].id}`, 'GET'],
    [`/uptab/v1/items/${own.items[0].id}`, 'POST', { title: '不能写入' }],
    [`/uptab/v1/items/${own.items[0].id}`, 'DELETE'],
    [`/uptab/v1/pages/${own.pages[0].id}`, 'POST', { title: '不能写入' }],
    [`/uptab/v1/pages/${own.pages[0].id}`, 'DELETE'],
    [`/uptab/v1/notes/${notes.notes[0].id}`, 'POST', { content: '不能写入' }],
    [`/uptab/v1/notes/${notes.notes[0].id}`, 'DELETE'],
    ['/wp/v2/settings', 'GET'],
  ]) {
    const result = await rest(page, path, method, body)
    assert.ok([403, 404].includes(result.status), `${method} ${path} must reject cross-user/admin access`)
    assert.notEqual(result.data.code, 'rest_no_route', 'Denial must come from permission or ownership checks')
    assert.notEqual(result.data.code, 'rest_cookie_invalid_nonce', 'Test must use a valid authenticated nonce')
  }
  assert.deepEqual(content(await exportBoard(page)), secondBefore)
  await context.clearCookies()
  await login(page, fixture)
  assert.deepEqual(content(await exportBoard(page)), before)
  check(label + ': subscriber A → B → A keeps separate data; cross-user read/update/delete and admin settings denied')
}

try {
  for (const address of ['pretty', 'query']) {
    const { context, page } = await contextFor(address)
    let guestWrites = 0
    const paths = new Set()
    let remote = false
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (routePath(url.href).startsWith('/uptab/v1/')) {
        paths.add(url.searchParams.has('rest_route') ? 'query' : 'pretty')
        if (!remote && request.method() !== 'GET') guestWrites++
      }
    })
    await operations(page, address + '/guest')
    await offlineNote(page, context, 'guest', address + '/guest')
    assert.equal(guestWrites, 0, 'Guest edits must not call remote write routes')
    const guestData = await page.evaluate(() => localStorage.getItem('uptab.guest.data'))
    remote = true
    await login(page, fixture)
    await operations(page, address + '/subscriber')
    await offlineNote(page, context, 'subscriber', address + '/subscriber')
    await accountIsolation(page, context, address)
    await context.clearCookies()
    await page.goto(fixture.pageUrl)
    await page.waitForFunction(() => window.uptabConfig?.guest === true && document.querySelector('.tabs__item'))
    assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), guestData)
    check(address + ': logout restores unchanged guest data; guest writes stayed local')
    assert.deepEqual([...paths], [address], 'Every application REST request must use the selected real address form')
    report.routes.push({ address, status: 'passed' })
    await context.close()
  }
  assert.deepEqual(pageErrors, [])
  report.status = 'passed'
} catch (error) {
  report.status = 'failed'
  report.error = error.message
  throw error
} finally {
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
