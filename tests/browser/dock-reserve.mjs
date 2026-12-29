import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { GUEST_DEFAULTS } from '../../frontend/src/data/preset.js'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const php = process.env.UPTAB_TEST_PHP || 'D:/webenv/php/8.3.36/php.exe'
const fixture = JSON.parse(execFileSync(php, [fileURLToPath(new URL('dock-reserve.php', import.meta.url))], { encoding: 'utf8' }))
assert.equal(GUEST_DEFAULTS.dock_reserve, false)
assert.equal(fixture.defaults.dock_reserve, false)
const origin = 'http://uptab.dock.test'
const css = await readFile(new URL('../../assets/dock.css', import.meta.url), 'utf8')
const report = { date: '2026-10-30', php: fixture.php, phpChecks: fixture.checks, checks: [], errors: [], source: 'production PHP methods and guest script with isolated settings fixtures' }
const browser = await chromium.launch({ headless: true })
report.chromium = browser.version()
const check = name => { report.checks.push(name); console.log('PASS ' + name) }
const guestCases = {
  fresh: null,
  missing: {},
  off: { dock_reserve: false },
  on: { dock_reserve: true },
  'global-off': { dock_reserve: true, dock_on_global: false },
}
try {
  for (const actor of ['guest', 'account']) {
    const cases = actor === 'guest' ? guestCases : { missing: {}, off: {}, on: {} }
    for (const [name, settings] of Object.entries(cases)) {
      const context = await browser.newContext({ viewport: { width: 1200, height: 800 } })
      if (actor === 'guest' && settings !== null) await context.addInitScript(({ origin, settings }) => {
        if (location.origin === origin) localStorage.setItem('uptab.guest.data', JSON.stringify({ settings, items: [] }))
      }, { origin, settings })
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fulfill({
        contentType: 'text/html', body: `<!doctype html><html><head><style>${css}</style><style>body{margin:0;padding-bottom:24px}footer{margin-top:400px;height:40px}</style>${actor === 'account' ? fixture.account_styles[name] : ''}</head><body><footer>原有页脚与备案号</footer>${actor === 'guest' ? fixture.guest_html : '<div class="uptab-dock-wrap"><nav class="uptab-dock"><a class="uptab-dock__item">书签</a></nav></div>'}</body></html>`,
      }) : route.abort())
      const page = await context.newPage()
      page.on('pageerror', error => report.errors.push(error.message))
      await page.goto(origin)
      if (name !== 'global-off') await page.locator('.uptab-dock__item').first().waitFor()
      const expected = name === 'on' ? 114 : 24
      assert.equal(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom)), expected)
      await page.setViewportSize({ width: 767, height: 800 })
      await page.locator('.uptab-dock__item').first().waitFor({ state: 'hidden' })
      await page.waitForFunction(() => parseFloat(getComputedStyle(document.body).paddingBottom) === 24)
      assert.equal(await page.locator('.uptab-dock__item').first().isVisible(), false)
      await page.setViewportSize({ width: 768, height: 800 })
      await page.waitForFunction(expected => parseFloat(getComputedStyle(document.body).paddingBottom) === expected, expected)
      if (name !== 'global-off') await page.locator('.uptab-dock__item').first().waitFor({ state: 'visible' })
      check(`${actor}/${name}: preserves existing footer spacing; enabled height and 767/768px visibility agree`)
      await context.close()
    }
  }
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.failure = error.stack
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('../../docs/dock-reserve-browser-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
}
