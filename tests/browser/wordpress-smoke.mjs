import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
const siteUrl = new URL(site)
assert.ok(siteUrl.protocol === 'http:' && siteUrl.hostname === 'uptab.test' && siteUrl.port, 'Use the isolated WordPress test site')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
assert.equal(new URL(fixture.pageUrl).origin, site)
const output = new URL('../../frontend/test-results/wordpress-smoke/', import.meta.url)
await mkdir(output, { recursive: true })
const report = { date: new Date().toISOString(), site, checks: [], errors: [], failedRequests: [] }
const browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1', '--no-proxy-server'] })
const labels = ['图标设置', '壁纸设置', '底栏设置', '时间设置', '其它设置', '搜索框', '搜索引擎', '组件设置', '热榜来源', '个人中心', '数据管理', '使用帮助与扩展']
const check = name => { report.checks.push(name); console.log('PASS ' + name) }
async function ready(page) {
  await page.locator('.wall[aria-busy="false"]').waitFor()
}
async function openSettings(page) {
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('dialog', { name: '设置', exact: true }).waitFor()
}
async function navigate(page, label) {
  if (await page.locator('.mobile-back').isVisible()) await page.locator('.mobile-back').click()
  await page.locator('.side__item').filter({ hasText: label }).click()
  await page.getByRole('heading', { name: label, exact: true, level: 2 }).waitFor()
}
try {
  for (const account of [false, true]) {
    const mode = account ? 'account' : 'guest'
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === site || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    page.on('pageerror', error => report.errors.push({ mode, message: error.message }))
    page.on('response', response => {
      if (response.url().startsWith(site) && response.status() >= 400) report.failedRequests.push({ mode, status: response.status(), path: new URL(response.url()).pathname })
    })
    if (account) {
      await page.goto(site + '/wp-login.php?redirect_to=' + encodeURIComponent(fixture.pageUrl))
      await page.locator('#user_login').fill(fixture.login)
      await page.locator('#user_pass').fill(fixture.password)
      await page.locator('#wp-submit').click()
      await page.waitForURL(url => !url.pathname.endsWith('/wp-login.php'))
    } else {
      await page.goto(fixture.pageUrl)
    }
    await ready(page)
    const runtime = await page.evaluate(() => ({
      version: window.uptabConfig.version, guest: window.uptabConfig.guest,
      userId: window.uptabConfig.user?.id,
      modules: [...document.querySelectorAll('script[type="module"][src]')].map(el => el.src),
    }))
    assert.notEqual(runtime.version, 'dev-preview')
    assert.ok(runtime.modules.some(url => url.includes('/wp-content/plugins/uptab-nav/assets/dist/')))
    assert.ok(runtime.modules.every(url => !url.includes(':5173/')))
    if (account) {
      assert.ok((await context.cookies()).some(cookie => cookie.name.startsWith('wordpress_logged_in_')))
    }
    check(mode + ': WordPress template loads the production plugin bundle')
    await page.screenshot({ path: fileURLToPath(new URL(mode + '-desktop.png', output)) })
    await openSettings(page)
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
      for (const label of labels) {
        await navigate(page, label)
        assert.equal(await page.locator('.body__scroll').evaluate(el => el.scrollWidth > el.clientWidth + 1), false, mode + '/' + width + '/' + label)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      }
      await navigate(page, '搜索框')
      const toolbar = page.locator('#wpadminbar')
      if (await toolbar.isVisible()) {
        const bar = await toolbar.boundingBox()
        const panel = await page.getByRole('dialog', { name: '设置', exact: true }).boundingBox()
        assert.ok(panel.y >= bar.y + bar.height, mode + ': WordPress toolbar must not cover the settings panel at ' + width + 'px')
      }
      await page.screenshot({ path: fileURLToPath(new URL(mode + '-settings-' + width + '.png', output)) })
      await page.getByRole('button', { name: '关闭设置', exact: true }).click()
      await openSettings(page)
      check(mode + ': all 12 settings sections fit at ' + width + 'px')
    }
    await page.setViewportSize({ width: 1440, height: 1000 })
    await navigate(page, '其它设置')
    const target = await page.evaluate(() => document.documentElement.dataset.uptabTheme === 'dark' ? 'light' : 'dark')
    const saved = account ? page.waitForResponse(response => {
      const url = new URL(response.url())
      return response.request().method() === 'POST' && (url.pathname.endsWith('/settings') || url.searchParams.get('rest_route')?.endsWith('/settings'))
    }) : null
    await page.locator('[data-setting-key="theme"]').getByRole('button', { name: target === 'dark' ? '深色' : '浅色', exact: true }).click()
    if (saved) assert.equal((await saved).status(), 200)
    await page.waitForFunction(() => document.querySelector('.save-status')?.dataset.status === 'success')
    await page.reload()
    await ready(page)
    await page.waitForFunction(target => document.documentElement.dataset.uptabTheme === target, target)
    if (account) {
      const persisted = await page.evaluate(async () => {
        const response = await fetch(window.uptabConfig.routes.bootstrap, { headers: { 'X-WP-Nonce': window.uptabConfig.nonce }, cache: 'no-store' })
        return { status: response.status, body: await response.json() }
      })
      assert.equal(persisted.status, 200)
      assert.equal(persisted.body.settings.theme, target)
    }
    check(mode + ': theme saves and survives reload' + (account ? ' through real REST and server bootstrap' : ' in local storage'))
    await context.close()
  }
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.failedRequests, [])
  check('No uncaught browser errors or failed local HTTP responses')
} catch (error) {
  report.failure = error.message
  throw error
} finally {
  await browser.close()
  await writeFile(new URL('report.json', output), JSON.stringify(report, null, 2) + '\n')
}
