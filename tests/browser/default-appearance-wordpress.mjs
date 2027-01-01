/** Visual and responsive checks for fresh defaults on the local WordPress page. */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { GUEST_DEFAULTS } from '../../frontend/src/data/preset.js'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const origin = 'http://nav.updh.cn'
const output = new URL('../../frontend/test-results/default-appearance/', import.meta.url)
await mkdir(output, { recursive: true })
const report = { checks: [], errors: [] }
const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP nav.updh.cn 127.0.0.1', '--no-proxy-server'] })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort()
  })
  const page = await context.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  const response = await page.goto(origin + '/nav')
  assert.equal(response.status(), 200)
  const ready = () => page.locator('.wall[aria-busy="false"]').waitFor()
  await ready()
  const defaults = await page.evaluate(async () => (await (await fetch(window.uptabConfig.routes.preset)).json()).defaults)
  assert.deepEqual(defaults, GUEST_DEFAULTS, 'PHP and offline defaults must match exactly')
  report.checks.push('PHP, guest and offline defaults match')
  for (const width of [1920, 1440, 1024, 800, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width > 768 ? 1000 : 844 })
    await page.locator('.grid').evaluate(el => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const layout = await page.evaluate(() => {
      const rect = selector => {
        const b = document.querySelector(selector).getBoundingClientRect()
        return { x: b.x, y: b.y, width: b.width, height: b.height, bottom: b.bottom, right: b.right }
      }
      return { grid: rect('.grid'), search: rect('.wall__top > .search'), clock: rect('.clock'),
        cells: [...document.querySelectorAll('.grid > *')].map(el => { const b = el.getBoundingClientRect(); return { x: b.x, right: b.right, bottom: b.bottom } }),
        pageOverflow: document.documentElement.scrollWidth > innerWidth,
        contentOverflow: document.querySelector('.wall__scroll').scrollWidth > document.querySelector('.wall__scroll').clientWidth,
        lunar: document.querySelector('.clock__sub').textContent.includes('农历') }
    })
    assert.equal(layout.pageOverflow || layout.contentOverflow, false, width + 'px: no horizontal overflow')
    assert.ok(layout.grid.x >= 0 && layout.grid.right <= width + 1)
    assert.ok(layout.grid.width <= 921 && layout.grid.y > layout.search.bottom)
    assert.ok(layout.clock.bottom < layout.search.y)
    assert.equal(layout.lunar, false)
    for (const cell of layout.cells) assert.ok(cell.x >= 0 && cell.right <= width + 1)
    if (width > 768) assert.equal(layout.search.width, 600)
    await page.screenshot({ path: fileURLToPath(new URL('desktop-' + width + '.png', output)) })
    report.checks.push(width + 'px: clock, search and icons fit with no overflow')
  }
  await page.getByRole('button', { name: '设置', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '设置', exact: true })
  await settings.locator('.side__item').filter({ hasText: '时间设置' }).click()
  assert.equal(await settings.locator('.body__scroll').evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
  assert.equal(await settings.locator('.dot.is-on').getAttribute('title'), GUEST_DEFAULTS.clock_color)
  await settings.locator('.mobile-back').click()
  await settings.locator('.side__item').filter({ hasText: '其它设置' }).click()
  await settings.getByRole('button', { name: '深色', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.dataset.uptabTheme === 'dark')
  await page.waitForFunction(() => document.querySelector('.save-status')?.dataset.status === 'success')
  await settings.getByRole('button', { name: '关闭设置', exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.screenshot({ path: fileURLToPath(new URL('desktop-dark.png', output)) })
  await page.reload(); await ready()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.theme), 'dark')
  report.checks.push('Clock default color selected; mobile settings fit; dark theme persists')
  assert.deepEqual(report.errors, [])
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser.close()
  await writeFile(new URL('report.json', output), JSON.stringify(report, null, 2))
}
