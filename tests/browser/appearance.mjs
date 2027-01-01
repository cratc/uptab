import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/, 'Use the isolated test site')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
assert.equal(new URL(fixture.pageUrl).origin, site)
const report = { date: '2026-10-30', version: '0.3.1', checks: [], errors: [] }
const browser = await chromium.launch({ headless: true,
  args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1', '--no-proxy-server'] })
report.chromium = browser.version()
const check = (name, details = {}) => { report.checks.push({ name, ...details }); console.log('PASS ' + name) }

async function context(mode, touch = false) {
  const c = await browser.newContext({ viewport: { width: touch ? 390 : 1440, height: 900 }, hasTouch: touch, isMobile: touch })
  await c.route('**/*', r => new URL(r.request().url()).origin === site ? r.continue() : r.abort())
  await c.addInitScript(({ mode, site }) => {
    if (location.origin === site) sessionStorage.setItem('uptab.restMode', mode)
  }, { mode, site })
  c.on('page', p => p.on('pageerror', e => report.errors.push(e.stack)))
  return c
}
async function ready(p) {
  await p.locator('.wall[aria-busy="false"] .minimal-control').waitFor()
  assert.equal(await p.getByRole('dialog', { name: '开始使用 uptab' }).count(), 0)
}
async function opacity(p, value) {
  await p.waitForFunction(value => Number(getComputedStyle(document.querySelector('.minimal-control__button')).opacity) === value, value)
}
async function appearance(p) {
  return p.locator('.wall__top > .search').evaluate(el => {
    const input = el.querySelector('input'), engine = el.querySelector('select')
    return { background: getComputedStyle(el).backgroundColor,
      ink: getComputedStyle(input).color, placeholder: getComputedStyle(input, '::placeholder').color,
      engineInk: getComputedStyle(engine).color, engineBackground: getComputedStyle(engine).backgroundColor,
      border: getComputedStyle(el).borderColor, opacity: getComputedStyle(el).opacity,
      width: getComputedStyle(el).width, radius: getComputedStyle(el).borderRadius }
  })
}
try {
  for (const mode of ['pretty', 'query']) {
    const c = await context(mode), p = await c.newPage()
    p.setDefaultTimeout(12000)
    await p.goto(fixture.pageUrl); await ready(p)
    await p.reload(); await ready(p)
    check(mode + ': fresh guest enters desktop directly before and after refresh')

    // Exercise the explicit help entry while keeping first-run auto-open disabled.
    await p.goto(fixture.pageUrl + '&uptab=dock'); await ready(p)
    await p.locator('.panel .side__item').filter({ hasText: '其它设置' }).click()
    await p.getByRole('button', { name: '重新打开使用帮助' }).click()
    await p.getByRole('dialog', { name: '开始使用 uptab' }).waitFor()
    await p.getByRole('button', { name: '下一步', exact: true }).click()
    await p.getByRole('button', { name: '返回', exact: true }).click()
    await p.getByRole('button', { name: '跳过 / 关闭', exact: true }).click()
    await p.locator('.panel .body__close').click()
    check(mode + ': help opens only from its explicit settings entry')

    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data')))
    assert.equal(await p.locator('.wall__top button.minimal-toggle, .clock__time[role="button"]').count(), 0)
    const corner = p.locator('.minimal-control'), button = p.locator('.minimal-control__button')
    const position = await corner.boundingBox()
    assert.ok(position.x > 1300 && position.y < 24)
    await p.mouse.move(600, 400); await opacity(p, 0)
    await corner.hover(); await opacity(p, 1)
    await button.click()
    await p.waitForFunction(() => document.documentElement.dataset.uptabMinimal === 'true')
    assert.equal(await p.locator('.grid').isVisible(), false)
    assert.deepEqual(await corner.boundingBox(), position)
    await p.mouse.move(600, 400); await opacity(p, 0)
    await corner.hover(); await opacity(p, 1)
    assert.equal(await button.getAttribute('aria-label'), '退出极简模式')
    await button.click()
    await p.waitForFunction(() => document.documentElement.dataset.uptabMinimal === 'false')
    assert.equal(await p.locator('.grid').isVisible(), true)
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.minimal === false)
    const after = await p.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data')))
    for (const key of ['pages', 'items', 'notes']) assert.deepEqual(after[key], before[key])
    check(mode + ': hidden corner icon reveals on hover, enters/exits at the same position and retains layout')

    await p.mouse.move(600, 400); await p.keyboard.press('Tab'); await button.focus(); await opacity(p, 1)
    await p.keyboard.press('Space')
    await p.waitForFunction(() => document.documentElement.dataset.uptabMinimal === 'true')
    await p.keyboard.press('Enter')
    await p.waitForFunction(() => document.documentElement.dataset.uptabMinimal === 'false')
    check(mode + ': keyboard focus reveals the icon and Space/Enter toggle both ways')

    for (const theme of ['light', 'dark']) for (const follow of [false, true]) for (const text of ['dark', 'light']) {
      await p.evaluate(({ theme, follow, text }) => {
        const data = JSON.parse(localStorage.getItem('uptab.guest.data'))
        Object.assign(data.settings, { theme, search_dark_follow: follow, search_text: text,
          search_width: 640, search_radius: 17, search_opacity: 83, minimal: false })
        localStorage.setItem('uptab.guest.data', JSON.stringify(data))
      }, { theme, follow, text })
      await p.reload(); await ready(p)
      const initial = await appearance(p), input = p.getByRole('combobox', { name: '搜索', exact: true })
      await input.click()
      await p.waitForFunction(() => getComputedStyle(document.querySelector('.wall__top > .search')).borderColor === 'rgba(0, 132, 255, 0.5)')
      const focused = await appearance(p)
      for (const key of ['background', 'ink', 'placeholder', 'engineInk', 'engineBackground']) assert.equal(focused[key], initial[key], key)
      assert.notEqual(initial.border, focused.border)
      await p.locator('.clock').click()
      assert.equal((await appearance(p)).background, initial.background)
      const isDark = theme === 'dark' && follow
      assert.equal(initial.background, isDark ? 'rgba(28, 35, 48, 0.58)' : 'rgba(255, 255, 255, 0.48)')
      assert.equal(initial.ink, isDark ? 'rgb(245, 245, 247)' : 'rgb(28, 28, 30)')
      assert.equal(initial.engineInk, initial.ink)
      assert.equal(initial.width, '640px'); assert.equal(initial.radius, '17px'); assert.equal(initial.opacity, '0.83')
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.search_text), text)
      check(`${mode}: ${theme}/follow=${follow}/stored text=${text} keeps search colors on focus/blur and retains appearance settings`, initial)
    }

    for (const width of [390, 768, 1366]) {
      await p.setViewportSize({ width, height: 900 })
      await p.evaluate(() => document.body.classList.add('admin-bar'))
      const bounds = await corner.boundingBox()
      assert.ok(bounds.x + bounds.width <= width && bounds.y >= (width <= 782 ? 46 : 32))
      if (width <= 768) {
        const tools = await p.locator('.mobile-tools').boundingBox()
        assert.ok(tools.x + tools.width <= bounds.x)
      }
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      check(`${mode}: ${width}px corner does not overlap mobile controls or WordPress admin bar`)
    }
    await c.close()
  }
  const touch = await context('pretty', true), phone = await touch.newPage()
  await phone.goto(fixture.pageUrl); await ready(phone); await opacity(phone, 1)
  await phone.getByRole('button', { name: '进入极简模式', exact: true }).tap()
  await phone.getByRole('button', { name: '退出极简模式', exact: true }).waitFor()
  await opacity(phone, 1)
  await phone.getByRole('button', { name: '退出极简模式', exact: true }).tap()
  check('Touch emulation: visible corner control can enter and exit minimal mode')
  await touch.close()
  assert.deepEqual(report.errors, [])
  check('No uncaught browser errors')
} catch (error) {
  report.errors.push(error.stack)
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('../../docs/appearance-browser-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
}
