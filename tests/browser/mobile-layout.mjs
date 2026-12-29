import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { GUEST_DEFAULTS, GUEST_LIMITS } from '../../frontend/src/data/preset.js'

// Render the shipped bundle with isolated browser data and mocked read-only APIs.
// No real WordPress account, database or site is changed by this check.
const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const root = new URL('../../', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('assets/dist/manifest.json', root), 'utf8'))
const entry = manifest['src/main.js']
const origin = 'http://uptab.mobile.test'
const output = new URL('docs/mobile-layout/', root)
await mkdir(output, { recursive: true })
const pages = Array.from({ length: 8 }, (_, index) => ({
  id: -(index + 1), title: ['常用', '工作', '设计', '阅读', '开发', '影音', '工具', '最后一个很长的分类名称'][index],
  icon: '', sort_order: index,
}))
const colors = ['#2563eb', '#059669', '#fb7299', '#24292f', '#f97316', '#e11d48']
const titles = ['百度', '知乎', '哔哩哔哩', 'GitHub', '淘宝', '网易云音乐', 'Figma', 'Cloudflare', '少数派', '维基百科', '掘金', '很长的书签名称也应该保持整齐']
const bookmark = (id, index, parent = 0) => ({
  id, kind: 'bookmark', zone: 'grid', page_id: -1, parent_id: parent,
  title: titles[index % titles.length], url: 'https://example.test/' + index, icon: '',
  w: 1, h: 1, pos_x: index * 2, pos_y: 12 + index, sort_order: index,
  payload: { glyph: titles[index % titles.length].slice(0, 1), color: colors[index % colors.length], margin: 0 },
})
const items = titles.map((_, index) => ({ ...bookmark(-100 - index, index),
  w: [1, 2, 4][index % 3], h: index % 2 + 1,
}))
items.push({ id: -200, kind: 'folder', zone: 'grid', page_id: -1, parent_id: 0,
  title: '我的文件夹', w: 4, h: 2, pos_x: 10, pos_y: 25, sort_order: 12, payload: {} })
for (let index = 0; index < 11; index++) items.push(bookmark(-210 - index, index, -200))
items.push({ id: -300, kind: 'widget', zone: 'grid', page_id: -1, parent_id: 0,
  title: '日历', w: 2, h: 2, pos_x: 20, pos_y: 30, sort_order: 13, payload: { widget_type: 'calendar' } })
items.push({ id: -301, kind: 'widget', zone: 'grid', page_id: -1, parent_id: 0,
  title: '未安装组件', w: 4, h: 2, pos_x: 30, pos_y: 40, sort_order: 14, payload: { widget_type: 'missing' } })
const report = { date: '2026-10-30', checks: [], errors: [], source: 'production bundle with mocked read-only APIs', realMobileDevice: 'not tested' }
const browser = await chromium.launch({ headless: true })
report.chromium = browser.version()
const check = (name, details = {}) => { report.checks.push({ name, ...details }); console.log('PASS ' + name) }
const types = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const profiles = {
  free: { icon_size: 144, gap_col: 90, gap_row: 90, label_size: 30, spread_width: 100,
    spread_unit: 'pixel', layout_mode: 'free', auto_wrap: false, search_width: 100, search_height: 100,
    clock_size: 128, menu_pos: 'left', menu_hidden: true, dock_hide_below: 320 },
  nowrap: { icon_size: 50, gap_col: 0, gap_row: 0, label_size: 10, spread_width: 15,
    spread_unit: 'percent', layout_mode: 'compact', auto_wrap: false, menu_hidden: false },
}

async function contextFor(source, settings) {
  const data = { schema: 1, pages, items, notes: [], settings: { ...GUEST_DEFAULTS, ...settings },
    userlib: [], categories: [], operations: {}, revision: 1, seq: { page: -50, item: -500, note: -500 } }
  const writes = []
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await context.addInitScript(({ data, origin, source }) => {
    if (location.origin !== origin) return
    const routes = Object.fromEntries(['session', 'bootstrap', 'settings', 'preset', 'wallpapers', 'hotSources', 'librarySites', 'libraryFetch', 'items', 'pages', 'notes', 'media']
      .map(key => [key, origin + '/wp-json/uptab/v1/' + key]))
    window.uptabConfig = { guest: source === 'guest', routes, home: origin + '/', login: origin + '/login' }
    window.uptabWallpaperConfig = { settings: data.settings }
    if (source === 'guest' && !localStorage.getItem('uptab.guest.data')) localStorage.setItem('uptab.guest.data', JSON.stringify(data))
  }, { data, origin, source })
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (request.method() !== 'GET') { writes.push(request.method() + ' ' + url.pathname); return route.abort() }
    if (url.pathname.startsWith('/assets/')) {
      const extension = url.pathname.slice(url.pathname.lastIndexOf('.'))
      return route.fulfill({ body: await readFile(new URL(url.pathname.slice(1), root)), contentType: types[extension] || 'application/octet-stream' })
    }
    if (url.pathname.startsWith('/wp-json/')) {
      let body = {}
      if (url.pathname.includes('/session/')) body = { user_id: source === 'guest' ? 0 : 1, guest: source === 'guest', nonce: 'test', login: origin + '/login' }
      else if (url.pathname.endsWith('/bootstrap')) body = { ...data, user: { id: 1 }, dock: [], defaults: GUEST_DEFAULTS, limits: GUEST_LIMITS }
      else if (url.pathname.endsWith('/preset')) body = { defaults: GUEST_DEFAULTS, limits: GUEST_LIMITS }
      else if (url.pathname.endsWith('/wallpapers')) body = { wallpapers: [] }
      else if (url.pathname.endsWith('/hotSources')) body = { sources: [] }
      else body = { items: [], categories: [], media: [], total: 0 }
      return route.fulfill({ json: body })
    }
    const css = entry.css.map(file => `<link rel="stylesheet" href="/assets/dist/${file}">`).join('')
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${css}<link rel="stylesheet" href="/assets/dock.css"></head><body><div class="uptab-wallpaper" aria-hidden="true"><div class="uptab-wallpaper__image"></div></div><div id="uptab-app"></div><script type="module" src="/assets/dist/${entry.file}"></script></body></html>` })
  })
  context.on('page', page => page.on('pageerror', error => report.errors.push(error.message)))
  return { context, writes, data }
}

async function ready(page) {
  await page.locator('.grid .tile').first().waitFor()
  await page.waitForFunction(() => document.querySelector('.grid-wrap.is-mobile') &&
    getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length === 4)
}

async function geometry(page) {
  return page.evaluate(() => {
    const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } }
    const grid = document.querySelector('.grid'), style = getComputedStyle(grid)
    return { columns: style.gridTemplateColumns.split(' ').length, flow: style.gridAutoFlow,
      layout: grid.dataset.layout, grid: rect(grid), icon: parseFloat(style.getPropertyValue('--ut-icon-size')),
      width: innerWidth, pageWidth: document.documentElement.scrollWidth,
      tiles: [...grid.querySelectorAll(':scope > .tile')].map(rect),
      all: [...grid.children].map(rect), tabs: rect(document.querySelector('.tabs')),
      tabStyle: getComputedStyle(document.querySelector('.tabs')).transform,
      labels: [...grid.querySelectorAll('.tile__label')].map(rect) }
  })
}

try {
  for (const source of ['guest', 'account']) for (const [profile, settings] of Object.entries(profiles)) {
    const { context, writes } = await contextFor(source, settings)
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    await page.goto(origin); await ready(page)
    const saved = await page.evaluate(() => localStorage.getItem('uptab.guest.data'))
    let previousIcon = 0
    for (const width of [320, 360, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 844 }); await ready(page)
      await page.waitForFunction(() => Math.abs(document.querySelector('.grid').getBoundingClientRect().width -
        Math.min(document.querySelector('.grid-wrap').getBoundingClientRect().width, 480)) < 1)
      await page.waitForFunction(() => {
        const grid = document.querySelector('.grid'), style = getComputedStyle(grid)
        return Math.abs(parseFloat(style.getPropertyValue('--ut-icon-size')) * 4 + parseFloat(style.columnGap) * 3 - grid.getBoundingClientRect().width) < 1
      })
      const g = await geometry(page)
      assert.equal(g.columns, 4); assert.equal(g.flow, 'row'); assert.equal(g.layout, 'compact')
      assert.ok(g.pageWidth <= width)
      assert.ok(g.icon > previousIcon); previousIcon = g.icon
      for (const tile of g.all) assert.ok(tile.x >= 0 && tile.right <= width + 1, JSON.stringify({ width, tile, grid: g.grid, icon: g.icon }))
      for (let index = 0; index < g.tiles.length; index++) {
        const tile = g.tiles[index]
        assert.ok(Math.abs(tile.width - g.icon) < 1 && Math.abs(tile.height - g.icon) < 1)
        if (index % 4) assert.ok(tile.x > g.tiles[index - 1].x && Math.abs(tile.y - g.tiles[index - 1].y) < 1)
        else if (index) assert.ok(tile.y > g.labels[index - 4].bottom)
      }
      assert.ok(g.tabs.y > 740 && g.tabs.bottom <= 844); assert.equal(g.tabStyle, 'none')
      assert.equal(await page.locator('.uptab-dock-wrap').isVisible(), false)
      for (const button of await page.locator('.mobile-tools button').all()) {
        assert.equal((await button.innerText()).trim(), '')
        assert.ok(await button.getAttribute('aria-label'))
        const bounds = await button.boundingBox(); assert.equal(bounds.width, 44); assert.equal(bounds.height, 44)
      }
      check(`${source}/${profile}: four columns, ordered square bookmarks and contained mixed tiles at ${width}px`, { icon: g.icon })
      if (source === 'guest' && profile === 'free' && [320, 390, 768].includes(width))
        await page.screenshot({ path: fileURLToPath(new URL(`mobile-${width}.png`, output)) })
    }
    await page.setViewportSize({ width: 390, height: 844 }); await ready(page)
    await page.locator('.folder .cell').first().tap()
    await page.getByRole('dialog', { name: '文件夹', exact: true }).waitFor()
    assert.equal(await page.locator('.fpanel__body').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 4)
    assert.equal(await page.locator('.fpanel__item').count(), 11)
    assert.ok(await page.locator('.fpanel__body').evaluate(el => el.scrollWidth <= el.clientWidth))
    await page.getByRole('button', { name: '关闭文件夹' }).tap()
    await page.locator('.mobile-tools').getByRole('button', { name: '设置', exact: true }).tap()
    await page.getByRole('dialog', { name: '设置', exact: true }).waitFor()
    await page.locator('.side__item').filter({ hasText: '图标设置' }).tap()
    assert.ok(await page.locator('.body__close').isVisible())
    await page.locator('.mobile-back').tap()
    await page.locator('.side__item').filter({ hasText: '底栏设置' }).tap()
    assert.equal(await page.locator('[data-setting-key="dock_reserve"] .switch').getAttribute('aria-pressed'), 'false')
    await page.locator('.body__close').tap()
    await page.locator('.mobile-tools').getByRole('button', { name: '我的书签', exact: true }).tap()
    await page.getByRole('dialog', { name: '内容市场', exact: true }).waitFor()
    await page.locator('.market__close').tap()
    await page.getByRole('button', { name: '切换到我的书签', exact: true }).tap()
    await page.waitForFunction(() => document.querySelector('.search__input').placeholder === '搜索我的书签…')
    await page.getByRole('button', { name: '切换到网页搜索', exact: true }).tap()
    await page.locator('.tabs__item').last().scrollIntoViewIfNeeded()
    await page.locator('.tabs__item').last().tap()
    await page.locator('.tabs__item[aria-current="page"]').filter({ hasText: '最后一个很长的分类名称' }).waitFor()
    assert.equal(await page.locator('.tabs__item').last().getAttribute('aria-current'), 'page')
    await page.locator('.tabs__item').first().scrollIntoViewIfNeeded()
    await page.locator('.tabs__item').first().tap()
    await ready(page)
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 }); await ready(page)
      await page.waitForFunction(() => {
        const grid = document.querySelector('.grid'), style = getComputedStyle(grid)
        return Math.abs(parseFloat(style.getPropertyValue('--ut-icon-size')) * 4 + parseFloat(style.columnGap) * 3 - grid.getBoundingClientRect().width) < 1
      })
      const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }), page.locator('.tile').first().tap()])
      await popup.close()
    }
    check(`${source}/${profile}: tapping a bookmark opens its link`)
    check(`${source}/${profile}: folder, icon settings and long bottom category list work by touch`)
    await page.reload(); await ready(page)
    assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), saved)
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.waitForFunction(profile => profile === 'free' ? document.querySelector('.grid').dataset.layout === 'free' : document.querySelector('.grid-wrap').classList.contains('is-nowrap'), profile)
    assert.equal(await page.locator('.grid').evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--ut-icon-size'))), settings.icon_size)
    assert.equal(await page.locator('.mobile-tools').isVisible(), false)
    await page.setViewportSize({ width: 667, height: 375 }); await ready(page)
    assert.ok(await page.locator('.tabs').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    await page.locator('.wall__scroll').evaluate(el => el.scrollTop = el.scrollHeight)
    assert.ok(await page.locator('.grid__add').evaluate(el => el.getBoundingClientRect().bottom < document.querySelector('.tabs').getBoundingClientRect().top))
    assert.equal(await page.evaluate(() => localStorage.getItem('uptab.guest.data')), saved)
    assert.deepEqual(writes, [])
    check(`${source}/${profile}: refresh and portrait/landscape/desktop changes preserve all stored sizes and positions`)
    await context.close()
  }
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.failure = error.stack
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('results.json', output), JSON.stringify(report, null, 2) + '\n')
}
