/** Confirm dialogs must cover the real WordPress application's stacking context. */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const origin = 'http://nav.updh.cn'
const output = new URL('../../frontend/test-results/confirm-layer/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP nav.updh.cn 127.0.0.1', '--no-proxy-server'] })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort()
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const response = await page.goto(origin + '/nav')
  assert.equal(response.status(), 200)
  await page.locator('.wall[aria-busy="false"]').waitFor()
  assert.ok(await page.evaluate(() => window.uptabConfig.guest), 'Use an isolated guest browser context')
  assert.equal(await page.locator('#uptab-app').evaluate(el => getComputedStyle(el).zIndex), '1000')
  const settings = page.getByRole('dialog', { name: '设置', exact: true })
  const confirm = page.locator('.dlg')
  async function assertOnTop() {
    for (const locator of [confirm, confirm.locator('h3'), confirm.getByRole('button', { name: '取消', exact: true }), confirm.getByRole('button', { name: '重置设置', exact: true })]) {
      assert.equal(await locator.evaluate(el => {
        const box = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }), true, 'Confirmation content and buttons must receive pointer hits above the desktop')
    }
    assert.equal(await confirm.evaluate(el => document.elementFromPoint(1, innerHeight - 1) === el.parentElement), true, 'Backdrop blocks clicks to the desktop')
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    await page.getByRole('button', { name: '设置', exact: true }).click()
    await settings.locator('.side__item').filter({ hasText: '图标设置' }).click()
    await settings.getByRole('button', { name: '重置此页设置', exact: true }).click()
    await confirm.getByRole('heading', { name: '重置当前设置页', exact: true }).waitFor()
    await assertOnTop()
    await page.screenshot({ path: fileURLToPath(new URL('reset-page-' + width + '.png', output)) })
    await confirm.getByRole('button', { name: '取消', exact: true }).click()
    await confirm.waitFor({ state: 'detached' })
    assert.equal(await settings.isVisible(), true)
    if (width <= 700) await settings.locator('.mobile-back').click()
    await settings.getByRole('searchbox', { name: '搜索设置', exact: true }).fill('图标大小')
    await settings.locator('.settings-results button').first().click()
    await settings.getByRole('button', { name: '重置此项', exact: true }).click()
    await confirm.getByRole('heading', { name: '重置此项设置', exact: true }).waitFor()
    await assertOnTop()
    await confirm.getByRole('button', { name: '重置设置', exact: true }).click()
    await confirm.waitFor({ state: 'detached' })
    assert.equal(await settings.isVisible(), true)
    await settings.getByRole('button', { name: '关闭设置', exact: true }).click()
    console.log('PASS ' + width + 'px: page/item reset dialogs cover the desktop; cancel and confirm work')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
