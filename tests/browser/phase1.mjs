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
const reportPath = process.env.UPTAB_TEST_REPORT_PATH || fileURLToPath(new URL('../../docs/phase1-browser-results.json', import.meta.url))
const report = { date: '2026-10-30', checks: [], sessions: [] }
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.UPTAB_TEST_BROWSER || undefined,
  args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1, MAP *.uptab.test 127.0.0.1', '--no-proxy-server'],
})
report.browser = browser.version()

function business(data) {
  return {
    pages: data.pages.map((page) => page.title),
    items: data.items.map((item) => ({
      title: item.title, kind: item.kind, zone: item.zone, sort: item.sort_order,
      parent: item.parent_index < 0 ? null : data.items[item.parent_index]?.title,
      page: data.pages[item.page_index]?.title,
    })).sort((a, b) => a.title.localeCompare(b.title)),
    notes: data.notes.map((note) => ({
      item: data.items[note.item_index]?.title, title: note.title, content: note.content,
      checked: !!note.checked, type: note.type, sort: note.sort_order,
    })).sort((a, b) => a.title.localeCompare(b.title)),
  }
}

async function originProbe(context, source, route, loggedIn, trusted) {
  const page = await context.newPage()
  await page.goto(source + '/_uptab_probe.html')
  const target = site + '/wp-json/uptab/v1' + route
  const cdp = await context.newCDPSession(page)
  const network = new Map()
  let requestId
  const entry = (id) => { if (!network.has(id)) network.set(id, {}); return network.get(id) }
  cdp.on('Network.requestWillBeSent', (event) => { if (event.request.url === target) requestId = event.requestId })
  cdp.on('Network.requestWillBeSentExtraInfo', (event) => {
    const headers = Object.fromEntries(Object.entries(event.headers).map(([key, value]) => [key.toLowerCase(), value]))
    Object.assign(entry(event.requestId), { cookieSent: !!headers.cookie, origin: headers.origin || null })
  })
  cdp.on('Network.responseReceivedExtraInfo', (event) => {
    const headers = Object.fromEntries(Object.entries(event.headers).map(([key, value]) => [key.toLowerCase(), value]))
    Object.assign(entry(event.requestId), {
      status: event.statusCode, allowOrigin: headers['access-control-allow-origin'] || null,
      allowCredentials: headers['access-control-allow-credentials'] || null,
      cacheControl: headers['cache-control'] || null,
      accelExpires: headers['x-accel-expires'] || null,
    })
  })
  await cdp.send('Network.enable')
  const result = await page.evaluate(async (url) => {
    try {
      const response = await fetch(url, { credentials: 'include', cache: 'no-store' })
      const body = await response.json()
      let authenticatedRead = null
      if (body.user_id && body.nonce) {
        authenticatedRead = (await fetch('/wp-json/uptab/v1/bootstrap', { headers: { 'X-WP-Nonce': body.nonce } })).status
      }
      return { readable: true, nonceIssued: !!body.nonce, loggedIn: !!body.user_id, authenticatedRead }
    } catch {
      return { readable: false, nonceIssued: false }
    }
  }, target)
  const row = { source, route: route.startsWith('/session/') ? '/session/<stamp>' : route, ...entry(requestId), ...result }
  report.sessions.push(row)
  assert.equal(row.cookieSent, loggedIn, 'Record whether the browser actually sent the login cookie')
  assert.equal(row.status, trusted ? 200 : 403)
  assert.match(row.cacheControl || '', /no-store/)
  assert.equal(row.accelExpires, '0')
  assert.equal(result.nonceIssued, trusted && loggedIn)
  if (trusted) {
    assert.equal(result.loggedIn, loggedIn)
    if (loggedIn) assert.equal(result.authenticatedRead, 200)
  } else {
    assert.equal(result.readable, false)
    assert.equal(row.allowOrigin, null)
    assert.equal(row.allowCredentials, null)
  }
  await cdp.detach()
  await page.close()
}

async function settingsData(page) {
  await page.goto(fixture.pageUrl + '&uptab=dock')
  await page.locator('.panel .side__item').filter({ hasText: '数据管理' }).click()
}

async function exportBoard(page) {
  await settingsData(page)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出为 JSON', exact: true }).click()
  const download = await pending
  const data = JSON.parse(await readFile(await download.path(), 'utf8'))
  await page.locator('.panel .body__close').click()
  return data
}

async function undoNotes(page, mode) {
  await page.locator('.tabs__item').filter({ hasText: mode === 'guest' ? '游客工作' : '工作' }).click()
  const widget = page.locator('.wtile').filter({ hasText: '项目笔记' })
  await widget.locator('.note-row__title').filter({ hasText: '项目说明' }).waitFor()
  await widget.click({ button: 'right', position: { x: 8, y: 8 } })
  await page.locator('.ctx').getByRole('button', { name: '删除', exact: true }).click()
  await page.locator('.bar__btn').waitFor()
  assert.equal(await widget.count(), 0)
  await page.locator('.bar__btn').click()
  await widget.locator('.note-row__title').filter({ hasText: '项目说明' }).waitFor()
  await page.reload()
  await widget.locator('.note-row__title').filter({ hasText: '项目说明' }).waitFor()
  await widget.getByRole('button', { name: '待办', exact: true }).click()
  await widget.locator('.note-row.is-done').filter({ hasText: '已完成' }).waitFor()
  report.checks.push(`${mode}: note undo persists content and checked todo after immediate reload`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await context.addInitScript(({site,ids})=>{if(location.origin!==site)return;try{for(const id of ['guest',...ids.map(id=>'user:'+id)])localStorage.setItem(`${location.origin}:${id}:onboarding:v1`,'seen')}catch(e){}},{site,ids:[fixture.userId,fixture.second?.userId].filter(Boolean)})
  await context.route('**/*', (route) => {
    const hostname = new URL(route.request().url()).hostname
    return hostname === 'uptab.test' || hostname.endsWith('.uptab.test') ? route.continue() : route.abort()
  })
  for (const route of ['/session', `/session/${Date.now()}`]) await originProbe(context, site, route, false, true)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const guestBoard = structuredClone(board)
  guestBoard.pages[0].title = '游客工作'
  guestBoard.notes[0].content += '\n游客独有内容'
  await settingsData(page)
  await page.locator('.data input[accept="application/json,.json"]').setInputFiles({ name: 'guest-board.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(guestBoard)) })
  await page.locator('.dlg').getByRole('button', { name: '导入', exact: true }).click()
  await page.locator('.toast').filter({ hasText: '已导入 2 页' }).waitFor()
  await page.locator('.panel .body__close').click()
  assert.equal(await page.locator('.tabs__item').count(), 2)
  await page.locator('.wtile').filter({ hasText: '项目笔记' }).waitFor()
  await page.locator('.tabs__item').filter({ hasText: '生活' }).click()
  await page.locator('.wtile').filter({ hasText: '生活待办' }).waitFor()
  assert.deepEqual(business(await exportBoard(page)), business(guestBoard))
  report.checks.push('guest: import immediately displays both pages, folder, Dock and notes; export preserves references')
  await undoNotes(page, 'guest')
  assert.deepEqual(business(await exportBoard(page)), business(guestBoard))
  const guestStorage = await page.evaluate(() => localStorage.getItem('uptab.guest.data'))

  await page.goto(site + '/wp-login.php?redirect_to=' + encodeURIComponent(fixture.pageUrl))
  await page.locator('#user_login').fill(fixture.login)
  await page.locator('#user_pass').fill(fixture.password)
  await page.locator('#wp-submit').click()
  await page.waitForURL((url) => !url.pathname.endsWith('/wp-login.php'))
  for (const route of ['/session', `/session/${Date.now()}`]) {
    await originProbe(context, site, route, true, true)
    await originProbe(context, site.replace('uptab.test', 'evil.uptab.test'), route, true, false)
    await originProbe(context, process.env.UPTAB_TEST_OTHER_ORIGIN || 'http://uptab.test:8899', route, true, false)
  }
  report.checks.push('both session routes: real same-site cross-origin cookies sent, response denied and CORS headers removed')

  // Reproduce cached guest HTML even though the browser now has a valid login cookie.
  await page.addInitScript(() => {
    let config
    Object.defineProperty(window, 'uptabConfig', { configurable: true,
      get: () => config,
      set: (value) => {
        value.guest = true
        value.nonce = 'expired-cached-html'
        for (const [key, route] of Object.entries(value.routes || {})) {
          const url = new URL(route, location.href)
          if (url.searchParams.has('rest_route')) {
            url.pathname = '/wp-json' + url.searchParams.get('rest_route')
            url.searchParams.delete('rest_route')
            value.routes[key] = url.href
          }
        }
        config = value
      },
    })
  })
  let automaticImports = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && decodeURIComponent(request.url()).includes('/data/import')) automaticImports++
  })
  await page.route('**/wp-json/**', (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'Test nginx 404' }))
  await page.goto(fixture.pageUrl)
  await page.locator('.tabs__item').filter({ has: page.locator('.tabs__text').filter({ hasText: /^工作$/ }) }).waitFor()
  assert.equal(await page.evaluate(() => window.uptabConfig.guest), false)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('uptab.restMode')), 'query')
  assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), guestStorage)
  assert.equal(automaticImports, 0)
  report.checks.push('cached guest HTML + expired nonce: login restored with query-route fallback; no guest upload')
  await undoNotes(page, 'logged-in')
  assert.deepEqual(business(await exportBoard(page)), business(board))
  await context.clearCookies()
  await page.reload()
  await page.locator('.tabs__item').filter({ hasText: '游客工作' }).waitFor()
  assert.equal(await page.evaluate(() => window.uptabConfig.guest), true)
  assert.equal(await page.evaluate(() => window.uptabConfig.nonce), '')
  assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), guestStorage)
  report.checks.push('logout: guest board preserved and stale login nonce cleared')
  assert.deepEqual(pageErrors, [])
  await context.close()
  report.status = 'passed'
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ status: report.status, browser: report.browser, checks: report.checks, originCases: report.sessions.length, reportPath }, null, 2))
} catch (error) {
  report.status = 'failed'
  report.error = error.message
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  throw error
} finally {
  await browser.close()
}
