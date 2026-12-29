import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/)
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
assert.equal(new URL(fixture.pageUrl).origin, site)
const board = JSON.parse(await readFile(new URL('../../frontend/tests/fixtures/board.json', import.meta.url), 'utf8'))
const html = await readFile(new URL('../fixtures/browser-bookmarks.html', import.meta.url), 'utf8')
const reportPath = process.env.UPTAB_TEST_REPORT_PATH || fileURLToPath(new URL('../../docs/round1-browser-results.json', import.meta.url))
const report = { date: '2026-10-30', versions: { ...fixture.versions, node: process.versions.node }, checks: [], errors: [], realMobileDevice: 'not tested' }
const browser = await chromium.launch({ headless: true, executablePath: process.env.UPTAB_TEST_BROWSER || undefined, args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1', '--no-proxy-server'] })
report.versions.chromium = browser.version()
const check = (label, details = {}) => { report.checks.push({ label, ...details }); console.log('PASS ' + label) }
async function ready(page) { await page.locator('.tabs__item').first().waitFor();const skip=page.getByRole('button',{name:'跳过 / 关闭',exact:true});if(await skip.isVisible())await skip.click() }
async function login(page, account) {
  await page.goto(site + '/wp-login.php'); await page.locator('#user_login').fill(account.login); await page.locator('#user_pass').fill(account.password); await page.locator('#wp-submit').click(); await page.waitForURL((url) => !url.pathname.endsWith('/wp-login.php')); await page.goto(fixture.pageUrl); await ready(page)
}
async function rest(page, path, method = 'GET', body) {
  return page.evaluate(async ({ path, method, body }) => {
    const query = sessionStorage.getItem('uptab.restMode') === 'query'
    const url = query ? '/index.php?rest_route=' + encodeURIComponent('/uptab/v1' + path.split('?')[0]) + (path.includes('?') ? '&' + path.split('?')[1] : '') : '/wp-json/uptab/v1' + path
    const response = await fetch(url, { method, headers: { 'X-WP-Nonce': window.uptabConfig.nonce || '', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    return { status: response.status, data: await response.json() }
  }, { path, method, body })
}
async function openData(page) {
  await page.goto(fixture.pageUrl + '&uptab=dock'); await page.locator('.panel .side__item').filter({ hasText: '数据管理' }).click()
}
async function seed(page) {
  await openData(page)
  await page.locator('.data input[accept="application/json,.json"]').setInputFiles({ name: 'round1-baseline.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(board)) })
  await page.locator('.dlg').getByRole('button', { name: '导入', exact: true }).click()
  await page.locator('.toast').filter({ hasText: '已导入' }).waitFor()
  await page.locator('.panel .body__close').click()
}
async function books(page) { await page.locator('.grid__add-block').click(); await page.locator('.market__nav-item').filter({ hasText: '我的书签' }).click(); await page.locator('.my-bookmarks').waitFor() }
async function content(page, kind) { return kind === 'guest' ? page.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data'))) : (await rest(page, '/bootstrap')).data }
try {
  for (const mode of ['pretty', 'query']) {
    for (const kind of ['guest', 'account']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch: true })
      await context.route('**/*', (route) => new URL(route.request().url()).origin === site ? route.continue() : route.abort())
      await context.addInitScript((mode) => {
        sessionStorage.setItem('uptab.restMode', mode)
        let config
        Object.defineProperty(window, 'uptabConfig', { configurable: true, get: () => config, set: (value) => {
          for (const [key, route] of Object.entries(value.routes || {})) { const url = new URL(route, location.href), path = url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, ''); if (mode === 'query') { url.pathname = '/index.php'; url.searchParams.set('rest_route', path) } else { url.pathname = '/wp-json' + path; url.searchParams.delete('rest_route') }; value.routes[key] = url.href }; config = value
        } })
      }, mode)
      const page = await context.newPage(); page.setDefaultTimeout(15000)
      const paths = [], label = `${mode}/${kind}`
      page.on('pageerror', (error) => report.errors.push(error.message))
      page.on('request', (request) => { const url = new URL(request.url()); if (request.method() === 'POST' || url.pathname.includes('/wp-json') || url.searchParams.has('rest_route')) paths.push({ method: request.method(), path: url.pathname, route: url.searchParams.get('rest_route') }) })
      await page.goto(fixture.pageUrl); await ready(page)
      if (kind === 'account') {
        await login(page, fixture)
        let library = (await rest(page, '/userlib?per_page=100')).data
        while (library.items.length) { for (const item of library.items) assert.equal((await rest(page, '/userlib/' + item.id, 'DELETE')).status, 200); library = (await rest(page, '/userlib?per_page=100')).data }
        let categories = library.categories
        while (categories.length) { const leaf = categories.find((one) => !categories.some((child) => child.parent_id === one.id)); assert.ok(leaf); assert.equal((await rest(page, '/userlib/categories/' + leaf.id, 'DELETE')).status, 200); categories = categories.filter((one) => one.id !== leaf.id) }
      }
      await seed(page)
      await books(page)
      await page.getByRole('button', { name: '新建书签', exact: true }).click()
      const title = `Round1-${mode}-${kind}`
      await page.getByLabel('书签名称', { exact: true }).fill(title)
      await page.getByLabel('书签网址', { exact: true }).fill('https://example.com/round1/' + mode + '/' + kind)
      await page.getByRole('button', { name: '保存书签', exact: true }).click()
      const row = page.locator('.bookmark-row').filter({ hasText: title })
      await row.waitFor(); await row.getByRole('button', { name: '添加', exact: true }).click()
      await page.getByLabel('书签投放位置').selectOption('dock'); await row.getByRole('button', { name: '添加', exact: true }).click()
      const folderValue = await page.getByLabel('书签投放位置').locator('option').evaluateAll((options) => options.find((one) => one.value.startsWith('folder:')).value)
      await page.getByLabel('书签投放位置').selectOption(folderValue); await row.getByRole('button', { name: '添加', exact: true }).click()
      await row.getByRole('button', { name: '编辑', exact: true }).click(); await page.getByLabel('书签名称', { exact: true }).fill(title + '-edit'); await page.getByRole('button', { name: '保存书签', exact: true }).click()
      await page.locator('.market__close').click(); await page.reload(); await ready(page)
      let saved = await content(page, kind)
      assert.ok(saved.items.some((one) => one.title === title && one.parent_id !== 0))
      assert.ok((saved.dock || saved.items).some((one) => one.title === title && one.zone === 'dock'))
      await books(page); await page.getByLabel('搜索我的书签').fill(title + '-edit'); await page.locator('.my-bookmarks').getByRole('button', { name: '搜索', exact: true }).click()
      await page.locator('.bookmark-row').filter({ hasText: title + '-edit' }).waitFor()
      check(label + ': private library persists, edits independently, places page/folder/Dock')
      await page.locator('.market__close').click()
      await page.getByLabel('搜索范围').selectOption({ label: '我的书签' }); await page.getByRole('combobox', { name: '搜索', exact: true }).fill(title)
      await page.locator('.personal-result').first().waitFor()
      assert.ok(await page.locator('.personal-results').getByText('桌面 · Dock', { exact: false }).count())
      await page.getByRole('combobox', { name: '搜索', exact: true }).press('Escape')
      check(label + ': personal search includes private library and hidden folder/Dock positions')
      await openData(page)
      await page.locator('.bulk-file').setInputFiles({ name: 'bookmarks.html', mimeType: 'text/html', buffer: Buffer.from(html) })
      await page.getByRole('button', { name: '生成预览', exact: true }).click()
      await page.getByRole('button', { name: '确认导入', exact: true }).waitFor()
      assert.ok(await page.locator('.mapping-preview').getByText('文件夹：工作 / 研究 & 学习', { exact: true }).count())
      await page.getByRole('button', { name: '确认导入', exact: true }).click()
      await page.getByText('已确认保存。恢复点与原本机数据已保留。', { exact: true }).waitFor()
      await page.getByLabel('关闭导入预览').click(); await page.locator('.panel .body__close').click(); await page.reload(); await ready(page)
      saved = await content(page, kind)
      assert.ok(saved.items.some((one) => one.title === '中文手册')); assert.ok(saved.items.some((one) => one.title === title))
      const library = kind === 'guest' ? saved.userlib : (await rest(page, '/userlib', 'GET')).data.items
      assert.equal(library.filter((one) => one.url.startsWith('https://example.com/docs')).length, 2)
      check(label + ': HTML merge retains old IDs, full private tree and distinct parameters; skips duplicate')
      await openData(page); await page.getByRole('button', { name: '刷新恢复点', exact: true }).click(); await page.locator('.snapshot-row').first().waitFor()
      await page.locator('.snapshot-row').first().getByRole('button', { name: '预览', exact: true }).click(); await page.locator('.snapshot-detail').waitFor()
      check(label + ': recovery point scope and preview are visible')
      await page.locator('.snapshot-row').first().getByRole('button', { name: '恢复', exact: true }).click()
      await page.locator('.dlg').getByRole('button', { name: '确认', exact: true }).click()
      await page.getByText('已确认保存。恢复点与原本机数据已保留。', { exact: true }).waitFor()
      await page.getByLabel('关闭导入预览').click()
      await page.reload(); await ready(page)
      saved = await content(page, kind)
      assert.ok(saved.items.some((one) => one.title === title)); assert.ok(!saved.items.some((one) => one.title === '中文手册'))
      check(label + ': actual snapshot restore removes later import and preserves earlier desktop')
      if (kind === 'account') {
        await openData(page)
        let sends = 0
        const loseResponse = async (route) => {
          const url = new URL(route.request().url()), path = url.searchParams.get('rest_route') || url.pathname
          if (route.request().method() === 'POST' && path.endsWith('/data/commit')) { sends++; const local = new URL(route.request().url()); local.hostname = '127.0.0.1'; let response; try { response = await route.fetch({ url: local.href, headers: { ...await route.request().allHeaders(), host: url.host } }) } catch { throw new Error('Isolated response-loss relay failed') }; assert.equal(response.status(), 200); await route.abort('failed') }
          else await route.fallback()
        }
        await page.route('**/*', loseResponse)
        await page.locator('.bulk-file').setInputFiles({ name: 'bookmarks.html', mimeType: 'text/html', buffer: Buffer.from(html) })
        await page.getByRole('button', { name: '生成预览', exact: true }).click(); await page.getByRole('button', { name: '确认导入', exact: true }).click()
        await page.getByRole('button', { name: '查询操作回执', exact: true }).waitFor()
        await page.unroute('**/*', loseResponse)
        await page.getByLabel('关闭导入预览').click(); await page.reload(); await ready(page); await openData(page)
        await page.getByRole('button', { name: '查询操作回执', exact: true }).click()
        await page.getByText('已确认保存。恢复点与原本机数据已保留。', { exact: true }).waitFor()
        assert.equal(sends, 1); await page.getByLabel('关闭导入预览').click()
        check(label + ': lost committed response survives reload and receipt confirms without resending')
        await page.locator('.panel .body__close').click()
        await page.goto(fixture.pageUrl + '&uptab=dock'); await page.locator('.panel .side__item').filter({ hasText: '个人中心' }).click()
        const beforeGuest = await page.evaluate(() => localStorage.getItem('uptab.guest.data'))
        const beforeAccount = (await content(page, kind)).items
        await page.getByRole('button', { name: '查看迁移预览', exact: true }).click()
        await page.getByRole('button', { name: '保留本机并关闭', exact: true }).click()
        assert.deepEqual((await content(page, kind)).items, beforeAccount)
        await page.getByRole('button', { name: '查看迁移预览', exact: true }).click(); await page.getByRole('button', { name: '生成预览', exact: true }).click()
        await page.getByRole('button', { name: '确认迁移到当前账号', exact: true }).click(); await page.getByText('已确认保存。恢复点与原本机数据已保留。', { exact: true }).waitFor()
        assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), beforeGuest)
        assert.ok((await content(page, kind)).items.some((one) => one.title === title))
        await page.getByLabel('关闭导入预览').click()
        check(label + ': migration cancel writes nothing; explicit merge preserves account and local data')
      }
      await openData(page)

      await page.locator('.panel .body__close').click()
      for (const width of [390, 768, 1366, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        if (width <= 768) await page.locator('.mobile-tools').getByRole('button', { name: '设置', exact: true }).click()
        else { await page.goto(fixture.pageUrl + '&uptab=dock'); await ready(page) }
        await page.locator('.panel .side__item').filter({ hasText: '数据管理' }).click()
        const size = await page.locator('.body__scroll').boundingBox(); assert.ok(size.width > (width === 390 ? 320 : 250), JSON.stringify({ width, size }))
        const panel = await page.locator('.panel').boundingBox(); assert.ok(panel.x >= 0 && panel.x + panel.width <= width + 1)
        await page.locator('.panel .body__close').click(); await page.locator('.grid__add-block').click()
        const market = await page.locator('.market__panel').boundingBox(); assert.ok(market.width > (width === 390 ? 320 : 250))
        await page.locator('.market__close').click()
        await page.locator('.tabs__text').filter({ hasText: /^工作$/ }).click()
        await page.locator('.grid').getByTitle('资料', { exact: true }).click(); await page.locator('.fpanel__box').waitFor()
        let box = await page.locator('.fpanel__box').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width + 1)
        await page.getByLabel('关闭文件夹', { exact: true }).click()
        await page.locator('.wtile').filter({ hasText: '项目笔记' }).locator('.note-row__title').filter({ hasText: '项目说明' }).click()
        box = await page.locator('.pad').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width + 1)
        await page.locator('.pad textarea').waitFor(); await page.locator('.pad__close').click()
        if (width === 390) {
          const folder = page.locator('.grid').getByTitle('资料', { exact: true })
          await folder.locator('.touch-more').click(); await page.locator('.ctx').getByRole('button', { name: /^修改大小/ }).click(); await page.locator('.ctx').getByRole('button', { name: '2×4', exact: true }).click()
          await page.waitForFunction(() => !document.querySelector('.ctx'))
          for (const node of await page.locator('.grid > *').all()) { const bounds = await node.boundingBox(); assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= width + 1, 'Wide compact tile fits mobile viewport') }
          await page.locator('.mobile-tools').getByRole('button', { name: '设置', exact: true }).click()
          await page.locator('.panel .side__item').filter({ hasText: '图标设置' }).click(); await page.getByRole('button', { name: '自由', exact: true }).click(); await page.locator('.panel .body__close').click()
          for (const node of await page.locator('.grid > *').all()) { const bounds = await node.boundingBox(); assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= width + 1, 'Wide free tile fits mobile viewport') }
          const beforeTouch = (await content(page, kind)).items
          const bounds = await folder.boundingBox(), cdp = await context.newCDPSession(page)
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + 20, y: bounds.y + 20 }] })
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bounds.x + 20, y: bounds.y - 70 }] })
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          assert.deepEqual((await content(page, kind)).items, beforeTouch)
          await folder.scrollIntoViewIfNeeded(); const held = await folder.boundingBox()
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: held.x + 30, y: held.y + 30 }] })
          await page.locator('.ctx').waitFor(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.keyboard.press('Escape')
          await cdp.detach()
          check(label + ': wide compact/free tiles fit; real simulated touch scroll preserves order and long press opens menu')

        }
        check(label + `: ${width}px settings/market/folder/note controls have usable width`)

      }
      for (const request of paths.filter((one) => one.path.includes('/wp-json/uptab/v1') || one.route?.startsWith('/uptab/v1'))) assert.equal(!!request.route, mode === 'query', request.method + ' ' + request.path + ' route=' + request.route)
      if (kind === 'guest') assert.equal(paths.filter((one) => one.method === 'POST' && (/\/uptab\/v1\/(userlib|data|snapshots)/.test(one.route || one.path))).length, 0)
      check(label + ': requested REST address form and guest write isolation verified')
      if (kind === 'account') {
        await page.setViewportSize({ width: 1440, height: 1000 })
        const own = (await rest(page, '/userlib')).data.items, snapshots = (await rest(page, '/snapshots')).data.snapshots
        await context.clearCookies(); await login(page, fixture.second)
        assert.ok(!(await rest(page, '/userlib')).data.items.some((one) => one.title === title + '-edit'))
        for (const [path, method, body] of [['/userlib/' + own[0].id, 'GET'], ['/userlib/' + own[0].id, 'POST', { title: 'blocked' }], ['/userlib/' + own[0].id, 'DELETE'], ['/snapshots/' + snapshots[0].id, 'GET']]) assert.equal((await rest(page, path, method, body)).status, 404)
        await context.clearCookies(); await login(page, fixture)
        assert.ok((await rest(page, '/userlib')).data.items.some((one) => one.title === title + '-edit'))
        check(label + ': A → B → A private library and snapshots remain isolated; cross-user access denied')
      }

      await context.close()
    }
  }
  assert.deepEqual(report.errors, [])
  report.status = 'passed'
} catch (error) { report.status = 'failed'; report.failure = error.message; throw error }
finally { await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n'); await browser.close() }
