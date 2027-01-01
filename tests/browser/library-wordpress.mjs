/** Real WordPress / OneNav integration using an isolated database and guest browser storage. */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/, 'Use the explicitly configured isolated WordPress test site')
assert.ok(process.env.UPTAB_TEST_FIXTURE_PATH, 'Set UPTAB_TEST_FIXTURE_PATH to the isolated browser fixture')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
const library = fixture.library
assert.ok(library?.siteId && library.detailUrl && library.siteTitle && library.rootName && library.childName, 'Prepare the 40-site library fixture first')
const desktopUrl = new URL(fixture.pageUrl)
assert.equal(desktopUrl.origin, site)
assert.equal(new URL(library.detailUrl).origin, site)
const output = new URL('../../frontend/test-results/library-wordpress/', import.meta.url)
await mkdir(output, { recursive: true })
const report = { date: new Date().toISOString(), site, versions: { ...fixture.versions }, checks: [], errors: [], themeErrors: [], failedPluginResponses: [], blockedWrites: [], realMobileDevice: 'not tested' }
const check = (name, details = {}) => { report.checks.push({ name, ...details }); console.log('PASS ' + name) }
const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1', '--no-proxy-server'] })
report.versions.chromium = browser.version()
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
context.setDefaultTimeout(20000)
await context.route('**/*', route => {
  const request = route.request(), url = new URL(request.url())
  if (['data:', 'blob:'].includes(url.protocol)) return route.continue()
  if (url.origin !== site) return route.abort()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
    report.blockedWrites.push({ method: request.method(), path: url.pathname, route: url.searchParams.get('rest_route') || '' })
    return route.abort()
  }
  return route.continue()
})
const page = await context.newPage()
let phase = 'desktop'
page.on('pageerror', error => (phase === 'theme' ? report.themeErrors : report.errors).push(error.message))
page.on('response', response => {
  const url = new URL(response.url())
  if (url.origin === site && response.status() >= 400 && (url.pathname.includes('/wp-json/uptab/v1/') || (url.searchParams.get('rest_route') || '').startsWith('/uptab/v1/'))) report.failedPluginResponses.push({ path: url.pathname, status: response.status() })
})
const market = page.getByRole('dialog', { name: '内容市场', exact: true })
const repo = market.locator('.repo')
const search = () => repo.getByRole('textbox', { name: '搜索网站名称或域名', exact: true })
const cards = () => repo.locator('article.card')
const screenshot = name => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) })
async function ready() { await page.locator('.wall[aria-busy="false"]').waitFor(); await page.locator('.tabs__item').first().waitFor() }
async function openRepo() {
  await page.getByRole('navigation', { name: '桌面操作', exact: true }).getByRole('button', { name: '我的书签', exact: true }).click()
  await market.waitFor()
  await market.locator('.market__nav-item').filter({ hasText: '网站仓库' }).click()
  await repo.waitFor()
}
async function waitCards(count) {
  await page.waitForFunction(expected => {
    const repo = document.querySelector('.repo')
    return repo && repo.querySelectorAll('article.card').length === expected && !repo.querySelector('.repo__loading, .repo__grid.is-busy') && !repo.querySelector('.repo__error')
  }, count)
}
async function snapshot() {
  return page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('uptab.guest.data') || 'null')
    return data ? JSON.stringify({ pages: data.pages, items: data.items, dock: data.dock, notes: data.notes }) : null
  })
}
async function readPublic(route, suffix = '', params = {}) {
  return page.evaluate(async ({ route, suffix, params }) => {
    const url = new URL(window.uptabConfig.routes[route], location.href)
    if (url.searchParams.has('rest_route')) url.searchParams.set('rest_route', url.searchParams.get('rest_route').replace(/\/$/, '') + suffix)
    else url.pathname = url.pathname.replace(/\/$/, '') + suffix
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) throw new Error('Public library endpoint failed: ' + response.status)
    return response.json()
  }, { route, suffix, params })
}
async function assertFits(label) {
  const box = await market.boundingBox(), width = page.viewportSize().width
  assert.ok(box.x >= -1 && box.x + box.width <= width + 1, label + ': panel stays in viewport')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, label + ': no page overflow')
  assert.equal(await market.locator('.market__panel').evaluate(element => element.scrollWidth > element.clientWidth + 1), false, label + ': no market content overflow')
}

try {
  assert.equal((await page.goto(desktopUrl.href, { waitUntil: 'domcontentloaded' })).status(), 200)
  await ready()
  const runtime = await page.evaluate(() => ({ guest: !!window.uptabConfig.guest, scripts: [...document.querySelectorAll('script[type="module"][src]')].map(element => element.src) }))
  assert.ok(runtime.guest, 'The browser context must remain a guest')
  assert.ok(runtime.scripts.some(url => url.includes('/wp-content/plugins/uptab-nav/assets/dist/')))
  assert.ok(runtime.scripts.every(url => !url.includes(':5173/')))
  const source = (await readPublic('librarySites', '/' + Number(library.siteId))).site
  assert.equal(source.title, library.siteTitle)
  const domain = new URL(source.url).hostname
  assert.ok(domain && !source.title.toLowerCase().includes(domain.toLowerCase()), 'Fixture title must not contain its domain, so URL search is independently tested')
  const categories = (await readPublic('libraryCategories')).categories
  const root = categories.find(category => category.name === library.rootName)
  assert.ok(root)
  const descendants = list => list.flatMap(category => [category, ...descendants(category.children || [])])
  const child = descendants(root.children || []).find(category => category.name === library.childName)
  assert.ok(child)
  const childExpected = await readPublic('librarySites', '', { term: child.id, page: 1, per_page: 30 })
  assert.ok(childExpected.items.length > 0)
  check('Real WordPress guest page, source lookup and hierarchical taxonomy load from the shipped bundle')

  await openRepo()
  await repo.getByRole('group', { name: '网站分类', exact: true }).getByRole('button', { name: library.rootName, exact: true }).click()
  await waitCards(30)
  assert.match(await repo.locator('.hint').last().textContent(), /一共 40 条/)
  const firstTitles = await cards().locator('.card__title').allTextContents()
  await repo.getByRole('button', { name: '下一页 ›', exact: true }).click()
  await waitCards(10)
  const secondTitles = await cards().locator('.card__title').allTextContents()
  assert.equal(firstTitles.filter(title => secondTitles.includes(title)).length, 0)
  await repo.getByRole('button', { name: '‹ 上一页', exact: true }).click()
  await waitCards(30)
  assert.deepEqual(await cards().locator('.card__title').allTextContents(), firstTitles)
  check('Repository renders 30 real sites per page and stable pagination covers all 40 seeded sites')

  await repo.getByRole('group', { name: library.rootName + '的子分类', exact: true }).getByRole('button', { name: library.childName, exact: true }).click()
  await waitCards(childExpected.items.length)
  assert.deepEqual(await cards().locator('.card__title').allTextContents(), childExpected.items.map(item => item.title))
  check('Selecting a real child category displays only its matching sites')
  const domainExpected = await readPublic('librarySites', '', { term: child.id, search: domain, page: 1, per_page: 30 })
  assert.ok(domainExpected.items.length)
  const domainResponse = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.origin === site && url.searchParams.get('search') === domain && response.status() === 200
  })
  await search().fill(domain)
  await domainResponse
  await waitCards(domainExpected.items.length)
  assert.deepEqual(await cards().locator('.card__title').allTextContents(), domainExpected.items.map(item => item.title))
  assert.equal(await search().inputValue(), domain)
  await screenshot('repository-desktop')
  check('Domain search matches website URLs independently of the title')

  const card = cards().first(), visible = domainExpected.items[0]
  assert.equal(await card.getByRole('link', { name: '访问' + visible.title, exact: true }).getAttribute('href'), new URL(visible.url, site).href)
  assert.equal(await card.getByRole('link', { name: '查看' + visible.title + '的主站详情', exact: true }).getAttribute('href'), new URL(visible.detail_url, site).href)
  await market.getByRole('button', { name: '关闭添加面板', exact: true }).click()
  await openRepo()
  assert.equal(await search().inputValue(), domain)
  await waitCards(domainExpected.items.length)
  assert.equal(await repo.getByRole('group', { name: library.rootName + '的子分类', exact: true }).getByRole('button', { name: library.childName, exact: true }).getAttribute('aria-pressed'), 'true')
  check('Visit and main-site details links are correct; closing and reopening preserves search and child category')

  await page.setViewportSize({ width: 390, height: 844 })
  await assertFits('390px repository')
  await screenshot('repository-mobile-390')
  await market.getByRole('button', { name: '关闭添加面板', exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 1000 })
  const before = await snapshot()

  phase = 'theme'
  assert.equal((await page.goto(library.detailUrl, { waitUntil: 'domcontentloaded' })).status(), 200)
  const mainEntry = page.locator('a.uptab-add-to-desktop')
  await mainEntry.waitFor()
  assert.equal(await mainEntry.count(), 1, 'The OneNav action and content filter must not produce duplicate entries')
  const intentUrl = new URL(await mainEntry.getAttribute('href'), site)
  assert.equal(intentUrl.searchParams.get('uptab_site'), String(library.siteId))
  assert.equal(intentUrl.origin, site)
  await mainEntry.scrollIntoViewIfNeeded()
  await screenshot('main-site-entry')
  phase = 'desktop'
  await mainEntry.click()
  await ready()
  const intent = page.getByRole('dialog', { name: '添加到我的桌面', exact: true })
  await intent.waitFor()
  await intent.getByRole('heading', { name: library.siteTitle, exact: true }).waitFor()
  assert.equal(await snapshot(), before, 'Opening the main-site intent does not write bookmarks')
  await intent.getByRole('button', { name: '取消', exact: true }).click()
  await intent.waitFor({ state: 'detached' })
  assert.equal(new URL(page.url()).searchParams.has('uptab_site'), false)
  assert.equal(await snapshot(), before, 'Cancel does not write bookmarks')
  check('The real WordPress details page has one desktop entry; opening and cancelling only previews')

  await page.goto(intentUrl.href, { waitUntil: 'domcontentloaded' })
  await ready(); await intent.waitFor()
  await intent.getByRole('heading', { name: library.siteTitle, exact: true }).waitFor()
  await screenshot('main-site-confirmation')
  await intent.getByRole('button', { name: '确认添加', exact: true }).click()
  await intent.waitFor({ state: 'detached' })
  assert.equal(new URL(page.url()).searchParams.has('uptab_site'), false)
  const added = await page.evaluate(siteId => JSON.parse(localStorage.getItem('uptab.guest.data')).items.filter(item => item.source === 'library' && Number(item.site_id) === Number(siteId)), library.siteId)
  assert.equal(added.length, 1)
  assert.equal(added[0].title, source.title)
  assert.equal(added[0].url, source.url)
  assert.equal(added[0].payload.desc, source.desc.slice(0, 200))
  check('Explicit main-site confirmation creates one independent guest bookmark with copied source fields')

  const tile = page.locator('.tile[data-item-id="' + added[0].id + '"]')
  await tile.click({ button: 'right' })
  await page.locator('.ctx').getByRole('button', { name: /查看来源|检查来源/ }).click()
  const sourceDialog = page.getByRole('dialog', { name: '检查来源更新', exact: true })
  await sourceDialog.waitFor()
  await sourceDialog.getByText('这条书签与主站来源一致。', { exact: true }).waitFor()
  assert.equal(await sourceDialog.getByRole('link', { name: '查看主站详情 ↗', exact: true }).getAttribute('href'), new URL(source.detail_url, site).href)
  const copiedSnapshot = await snapshot()
  await screenshot('source-preview-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  assert.equal(await sourceDialog.evaluate(element => element.scrollWidth > element.clientWidth + 1), false)
  await screenshot('source-preview-mobile-390')
  await sourceDialog.getByRole('button', { name: '关闭', exact: true }).click()
  assert.equal(await snapshot(), copiedSnapshot)
  check('Bookmark context menu opens a read-only source preview that fits a 390px viewport')

  await page.reload({ waitUntil: 'domcontentloaded' }); await ready()
  assert.equal(await page.locator('.tile[data-item-id="' + added[0].id + '"]').count(), 1)
  const attemptedPluginWrites = report.blockedWrites.filter(request => request.path.includes('/wp-json/uptab/v1/') || request.route.startsWith('/uptab/v1/'))
  assert.deepEqual(attemptedPluginWrites, [], 'Guest operations must not attempt server writes')
  assert.deepEqual(report.failedPluginResponses, [])
  assert.deepEqual(report.errors, [])
  check('Guest copy survives reload with no plugin write requests, failed plugin responses or uncaught app errors')
} catch (error) {
  report.failure = error.stack || error.message
  await screenshot('failure').catch(() => {})
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('report.json', output), JSON.stringify(report, null, 2) + '\n')
}
