/** Guest integration checks against the real local WordPress plugin page. */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const target = new URL(process.env.UPTAB_MARKET_TEST_URL || 'http://nav.updh.cn/nav')
assert.equal(target.protocol, 'http:')
assert.equal(target.hostname, 'nav.updh.cn', 'Use the authorized local WordPress site')
const output = new URL('../../frontend/test-results/market-wordpress/', import.meta.url)
await mkdir(output, { recursive: true })
const catalog = JSON.parse(await readFile(new URL('../../assets/wallpapers/manifest.json', import.meta.url), 'utf8'))
assert.equal(catalog.items.length, 12)
const report = { date: new Date().toISOString(), site: target.origin, checks: [], errors: [], failedResponses: [] }
const check = (name, details = {}) => { report.checks.push({ name, ...details }); console.log('PASS ' + name) }
const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP nav.updh.cn 127.0.0.1', '--no-proxy-server'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
await context.route('**/*', route => {
  const url = new URL(route.request().url())
  return url.origin === target.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort()
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
page.on('pageerror', error => report.errors.push(error.message))
page.on('response', response => {
  const url = new URL(response.url())
  if (url.origin === target.origin && response.status() >= 400) report.failedResponses.push({ path: url.pathname, status: response.status() })
})
const market = page.getByRole('dialog', { name: '内容市场', exact: true })
const preview = page.getByRole('dialog', { name: '壁纸裁剪预览', exact: true })
const cards = () => market.locator('.wallpaper-card')
const source = name => market.getByRole('navigation', { name: '壁纸来源', exact: true }).getByRole('button', { name, exact: true })
async function ready() { await page.locator('.wall[aria-busy="false"]').waitFor() }
async function openMarket() {
  await page.getByRole('navigation', { name: '桌面操作', exact: true }).getByRole('button', { name: '我的书签', exact: true }).click()
  await market.waitFor()
}
async function section(name) {
  await market.locator('.market__nav-item').filter({ hasText: name }).click()
  await market.getByRole('heading', { name, exact: true, level: 2 }).waitFor()
}
async function countCards(count) {
  await page.waitForFunction(count => document.querySelectorAll('.wallpaper-card').length === count, count)
}
async function assertFits(label) {
  const box = await market.boundingBox()
  const width = page.viewportSize().width
  assert.ok(box.x >= -1 && box.x + box.width <= width + 1, label + ': panel stays inside viewport')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, label + ': no page overflow')
  assert.equal(await market.locator('.market__panel').evaluate(el => el.scrollWidth > el.clientWidth + 1), false, label + ': no content overflow')
}
const screenshot = name => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) })
try {
  const response = await page.goto(target.href, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  await ready()
  const runtime = await page.evaluate(() => ({
    guest: window.uptabConfig.guest, version: window.uptabConfig.version,
    scripts: [...document.querySelectorAll('script[type="module"][src]')].map(el => el.src),
  }))
  assert.ok(runtime.guest)
  assert.notEqual(runtime.version, 'dev-preview')
  assert.ok(runtime.scripts.some(url => url.includes('/wp-content/plugins/uptab-nav/assets/dist/')))
  assert.ok(runtime.scripts.every(url => !url.includes(':5173/')))
  check('Real WordPress guest template loads the production plugin bundle')
  await openMarket()
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 })
    for (const name of ['我的书签', '网站仓库', '自定义网站', '小组件', '壁纸']) {
      await section(name)
      await assertFits(width + 'px ' + name)
      assert.equal(await market.evaluate(el => {
        const box=el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(box.right - 6, Math.min(box.bottom - 12, innerHeight * .76)))
      }), true, 'Theme floating tools must remain below the market')
    }
    await source('内置壁纸').click()
    await countCards(12)
    await screenshot('wallpapers-' + width)
    check('All five market sections fit at ' + width + 'px')
  }

  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const image of await cards().locator('img').all()) {
    await image.scrollIntoViewIfNeeded()
    const dimensions = await image.evaluate(async image => { await image.decode(); return { width: image.naturalWidth, height: image.naturalHeight } })
    assert.equal(dimensions.width, 480)
    assert.equal(dimensions.height, 270)
  }
  const loaded = await page.evaluate(async () => {
    const response = await fetch(window.uptabConfig.routes.wallpapers, { cache: 'no-store' })
    if (!response.ok) throw new Error('Wallpaper REST response: ' + response.status)
    const data = await response.json()
    const builtins = data.wallpapers.filter(item => item.source === 'builtin')
    for (const item of builtins) {
      const image = new Image(); image.src = item.url; await image.decode()
      if (image.naturalWidth !== 2560 || image.naturalHeight !== 1440) throw new Error('Wrong full-size wallpaper dimensions')
    }
    return builtins.length
  })
  assert.equal(loaded, 12)
  check('All 12 builtin thumbnails and full-resolution images load through real WordPress URLs')

  const first = catalog.items[0]
  const trigger = market.getByRole('button', { name: '预览：' + first.title, exact: true })
  await trigger.click()
  await preview.waitFor()
  assert.equal(await market.locator('.wallpaper-preview').count(), 0, 'Preview is teleported outside the market dialog')
  await preview.locator('.crop img').evaluate(image => image.decode())
  assert.equal(await preview.evaluate(el => { const box=el.getBoundingClientRect(); return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) }), true, 'Preview stays above the fullscreen plugin application')
  await screenshot('wallpaper-preview')
  await page.keyboard.press('Escape')
  await preview.waitFor({ state: 'detached' })
  assert.equal(await market.isVisible(), true)
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true)
  await trigger.click()
  await preview.getByRole('button', { name: '关闭壁纸预览', exact: true }).click()
  await preview.waitFor({ state: 'detached' })
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true)
  check('Independent wallpaper preview closes by Escape and button, preserving the market and restoring focus')

  await market.getByRole('button', { name: '收藏：' + first.title, exact: true }).click()
  await market.getByRole('button', { name: '仅收藏', exact: true }).click()
  await countCards(1)
  assert.equal(await cards().locator('h3').textContent(), first.title)
  await market.getByRole('button', { name: '仅收藏', exact: true }).click()
  await countCards(12)
  await market.getByRole('combobox', { name: '筛选壁纸分类', exact: true }).selectOption('abstract')
  await countCards(3)
  await market.getByRole('combobox', { name: '筛选壁纸分类', exact: true }).selectOption('all')
  await countCards(12)
  check('Favorite toggle, favorites-only filtering and category filtering work')

  await market.getByRole('button', { name: '应用：' + first.title, exact: true }).click()
  const selected = 'builtin:' + first.id
  await page.waitForFunction(ref => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.wallpaper === ref, selected)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.wallpaper), selected)
  await page.waitForFunction(() => document.documentElement.dataset.uptabWallpaper === 'custom' && document.documentElement.style.getPropertyValue('--ut-wallpaper-image').includes('/assets/wallpapers/full/'))
  await openMarket(); await section('壁纸'); await source('内置壁纸').click(); await countCards(12)
  const current = cards().filter({ has: page.getByRole('heading', { name: first.title, exact: true, level: 3 }) })
  assert.equal(await current.locator('.current-badge').isVisible(), true)
  check('Applying a new builtin wallpaper survives refresh with its portable builtin reference')

  await market.locator('.wallpaper-import summary').click()
  await market.getByRole('combobox', { name: '壁纸上传位置', exact: true }).selectOption('local')
  await market.getByLabel('上传壁纸图片', { exact: true }).setInputFiles(fileURLToPath(new URL('../../assets/wallpapers/' + first.full, import.meta.url)))
  await source('本机上传').click()
  await countCards(1)
  await cards().locator('img').evaluate(image => image.decode())
  await cards().locator('.image').click()
  await preview.waitFor()
  await preview.locator('.crop img').evaluate(image => image.decode())
  await preview.getByRole('button', { name: '删除本机图片', exact: true }).click()
  await preview.waitFor({ state: 'detached' })
  await countCards(0)
  assert.equal(await market.locator('.gallery-empty').isVisible(), true)
  check('Local wallpaper upload, local source, preview and deletion work without account upload')

  await market.getByRole('button', { name: '关闭添加面板', exact: true }).click()
  await page.getByRole('navigation', { name: '桌面操作', exact: true }).getByRole('button', { name: '设置', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '设置', exact: true })
  await settings.locator('.side__item').filter({ hasText: '其它设置' }).click()
  await settings.locator('[data-setting-key="theme"]').getByRole('button', { name: '深色', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.dataset.uptabTheme === 'dark')
  await page.waitForFunction(() => document.querySelector('.save-status')?.dataset.status === 'success')
  await settings.getByRole('button', { name: '关闭设置', exact: true }).click()
  await openMarket(); await section('壁纸'); await source('内置壁纸').click(); await countCards(12)
  await assertFits('dark theme')
  await screenshot('wallpapers-dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await assertFits('dark theme 390px')
  await screenshot('wallpapers-dark-mobile')
  check('Dark theme market remains visible and fits desktop and mobile viewports')
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.failedResponses, [])
  check('No uncaught browser errors or failed local HTTP responses')
} catch (error) {
  report.failure = error.message
  await screenshot('failure').catch(() => {})
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('report.json', output), JSON.stringify(report, null, 2) + String.fromCharCode(10))
}
