import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('playwright')
const site = process.env.UPTAB_TEST_SITE_URL
assert.match(site || '', /^http:\/\/uptab\.test:\d+$/, 'Use the isolated test site')
const fixture = JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH, 'utf8'))
assert.equal(new URL(fixture.pageUrl).origin, site)
const reportPath = process.env.UPTAB_TEST_REPORT_PATH || fileURLToPath(new URL('../../docs/wallpaper-first-paint-browser-results.json', import.meta.url))
const report = { date: '2026-10-30', versions: { ...fixture.versions, node: process.versions.node }, checks: [] }
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1000"><defs><linearGradient id="bg"><stop stop-color="#0d716b"/><stop offset="1" stop-color="#213f64"/></linearGradient></defs><rect width="1440" height="1000" fill="url(#bg)"/></svg>'
const wallpaper = site + '/_uptab_wallpaper.svg'
const browser = await chromium.launch({ headless: true, executablePath: process.env.UPTAB_TEST_BROWSER || undefined,
  args: ['--host-resolver-rules=MAP uptab.test 127.0.0.1', '--no-proxy-server'] })
report.versions.chromium = browser.version()
const pageErrors = []

function check(label, details = {}) {
  report.checks.push({ label, ...details })
  console.log('PASS ' + label)
}

async function openContext() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await context.addInitScript(({site,ids})=>{if(location.origin!==site)return;try{for(const id of ['guest',...ids.map(id=>'user:'+id)])localStorage.setItem(`${location.origin}:${id}:onboarding:v1`,'seen')}catch(e){}},{site,ids:[fixture.userId,fixture.second?.userId].filter(Boolean)})
  const gates = { main: null, bootstrap: null }
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== site) return route.abort()
    if (url.pathname === '/_uptab_wallpaper.svg') return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    if (url.pathname === '/_uptab_broken.svg') return route.fulfill({ status: 404, body: 'Missing image' })
    if (gates.main && /\/uptab-nav\/assets\/dist\/.*\.js$/.test(url.pathname)) await gates.main
    const rest = url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, '')
    if (gates.bootstrap && rest === '/uptab/v1/bootstrap') await gates.bootstrap
    await route.continue()
  })
  await context.addInitScript(() => {
    window.wallpaperStates = []
    const observer = new MutationObserver(() => {
      const state = document.documentElement?.dataset.uptabWallpaper
      if (state && window.wallpaperStates.at(-1) !== state) window.wallpaperStates.push(state)
    })
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-uptab-wallpaper'] })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => pageErrors.push({ message: error.message, stack: error.stack, url: page.url() }))
  return { context, page, gates }
}

async function snapshot(page) {
  return page.evaluate(() => {
    const layer = document.querySelector('.uptab-wallpaper')
    const image = document.querySelector('.uptab-wallpaper__image')
    const mount = document.getElementById('uptab-app')
    const wall = document.querySelector('.wall')
    return {
      state: document.documentElement.dataset.uptabWallpaper,
      image: image && getComputedStyle(image).backgroundImage,
      filter: image && getComputedStyle(image).filter,
      defaultImage: layer && getComputedStyle(layer).backgroundImage,
      mountBackground: mount && getComputedStyle(mount).backgroundImage,
      wallBackground: wall && getComputedStyle(wall).backgroundImage,
      bootPlaceholder: !!document.querySelector('.uptab-boot'),
      desktopReady: !!document.querySelector('.tabs__item'),
      states: [...window.wallpaperStates],
    }
  })
}

async function guestSettings(page, settings, localImage = false) {
  await page.goto(fixture.pageUrl)
  await page.locator('.tabs__item').first().waitFor()
  await page.evaluate(async ({ settings, svg, localImage }) => {
    const saved = JSON.parse(localStorage.getItem('uptab.guest.data'))
    saved.settings = { ...saved.settings, ...settings }
    localStorage.setItem('uptab.guest.data', JSON.stringify(saved))
    if (localImage) {
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('uptab-nav')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('wallpapers', 'readwrite')
          const blob = new Blob([svg], { type: 'image/svg+xml' })
          tx.objectStore('wallpapers').put({ id: 'browser-selected', name: 'custom.svg', blob, type: blob.type, size: blob.size, createdAt: Date.now() })
          tx.oncomplete = () => { db.close(); resolve() }
          tx.onerror = () => { db.close(); reject(tx.error) }
        }
      })
    }
  }, { settings, svg, localImage })
}

async function login(page) {
  await page.goto(site + '/wp-login.php?redirect_to=' + encodeURIComponent(fixture.pageUrl))
  await page.locator('#user_login').fill(fixture.login)
  await page.locator('#user_pass').fill(fixture.password)
  await page.locator('#wp-submit').click()
  await page.waitForURL((url) => !url.pathname.endsWith('/wp-login.php'))
  await page.goto(fixture.pageUrl)
  await page.waitForFunction(() => window.uptabConfig?.guest === false && document.querySelector('.tabs__item'))
}

async function accountSettings(page, settings) {
  const saved = await page.evaluate(async (settings) => {
    const response = await fetch(window.uptabConfig.routes.settings, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': window.uptabConfig.nonce },
      body: JSON.stringify(settings),
    })
    return { status: response.status, settings: (await response.json()).settings }
  }, settings)
  assert.equal(saved.status, 200)
  assert.equal(saved.settings.wallpaper, settings.wallpaper)
}

async function navigateFromOtherPage(page) {
  await page.goto(site + '/_uptab_probe.html')
  await page.evaluate((href) => {
    const link = document.createElement('a')
    link.href = href
    link.textContent = 'Open navigation page'
    document.body.append(link)
  }, fixture.pageUrl)
  // WordPress 可以把 page_id 地址规范化为漂亮链接。
  const navigation = page.waitForURL((url) => url.origin === site && url.pathname !== '/_uptab_probe.html', { waitUntil: 'commit' })
  await page.getByRole('link', { name: 'Open navigation page' }).click({ noWaitAfter: true })
  await navigation
}

async function delayedNavigation({ page, gates }, label) {
  let releaseMain
  let releaseBootstrap
  gates.main = new Promise((resolve) => { releaseMain = resolve })
  gates.bootstrap = new Promise((resolve) => { releaseBootstrap = resolve })
  try {
    await navigateFromOtherPage(page)
    await page.waitForFunction(() => document.documentElement.dataset.uptabWallpaper === 'custom' && document.querySelector('.uptab-boot'))
    const early = await snapshot(page)
    assert.equal(early.desktopReady, false)
    assert.equal(early.defaultImage, 'none')
    assert.equal(early.mountBackground, 'none')
    assert.equal(early.states.includes('default'), false)
    assert.match(early.filter, /brightness\(0\.75\) blur\(8px\)/)
    check(label + ': saved wallpaper appears while the application script is blocked', early)
    await page.screenshot({ path: fileURLToPath(new URL(`../../docs/wallpaper-first-paint-${label}.png`, import.meta.url)) })

    gates.main = null
    releaseMain()
    await page.locator('.wall').waitFor()
    const loading = await snapshot(page)
    assert.equal(loading.desktopReady, false)
    assert.equal(loading.image, early.image)
    assert.equal(loading.wallBackground, 'none')
    check(label + ': Vue mounting preserves the wallpaper while bootstrap is blocked')

    gates.bootstrap = null
    releaseBootstrap()
    await page.locator('.tabs__item').first().waitFor()
    const ready = await snapshot(page)
    assert.equal(ready.state, 'custom')
    assert.equal(ready.image, early.image)
    assert.equal(ready.filter, early.filter)
    assert.equal(ready.states.includes('default'), false)
    check(label + ': initialized desktop preserves the same image and filters')
  } finally {
    gates.main = gates.bootstrap = null
    releaseMain()
    releaseBootstrap()
  }
}

async function clearThroughSettings(page, label) {
  await page.goto(fixture.pageUrl + '&uptab=dock')
  await page.locator('.panel .side__item').filter({ hasText: '壁纸设置' }).click()
  const savedResponse = label === 'account' ? page.waitForResponse((response) => {
    const url = new URL(response.url())
    const rest = url.searchParams.get('rest_route') || url.pathname.replace(/^\/wp-json/, '')
    return rest === '/uptab/v1/settings' && response.request().method() === 'POST'
  }) : null
  await page.getByRole('button', { name: '恢复默认背景', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.dataset.uptabWallpaper === 'default')
  if (label === 'account') {
    const response = await savedResponse
    assert.equal(response.status(), 200)
    assert.equal((await response.json()).settings.wallpaper, '')
  } else {
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('uptab.guest.data')).settings.wallpaper === '')
  }
  await page.reload()
  await page.locator('.tabs__item').first().waitFor()
  const cleared = await snapshot(page)
  assert.equal(cleared.state, 'default')
  assert.match(cleared.defaultImage, /radial-gradient/)
  check(label + ': restoring the default is persisted across reload')
}

try {
  const settings = { wallpaper, wallpaper_dim: 30, wallpaper_bright: 75, wallpaper_blur: 8, wall_auto_switch: 'never' }
  for (const label of ['guest', 'local', 'account']) {
    const session = await openContext()
    try {
      if (label === 'account') {
        await login(session.page)
        await accountSettings(session.page, settings)
      } else {
        await guestSettings(session.page, { ...settings, wallpaper: label === 'local' ? 'local:browser-selected' : wallpaper }, label === 'local')
      }
      await delayedNavigation(session, label)
      await clearThroughSettings(session.page, label)
    } finally { await session.context.close() }
  }

  for (const [label, configured] of [['missing-local', 'local:missing'], ['broken-image', site + '/_uptab_broken.svg']]) {
    const session = await openContext()
    try {
      await guestSettings(session.page, { wallpaper: configured })
      await navigateFromOtherPage(session.page)
      await session.page.waitForFunction(() => document.documentElement.dataset.uptabWallpaper === 'default')
      await session.page.locator('.tabs__item').first().waitFor()
      const fallback = await snapshot(session.page)
      assert.equal(fallback.state, 'default')
      assert.match(fallback.defaultImage, /linear-gradient/)
      check(label + ': unavailable wallpaper falls back and the desktop remains usable')
    } finally { await session.context.close() }
  }
  assert.deepEqual(pageErrors, [], 'No uncaught browser errors')
  check('no uncaught browser errors')
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n')
  console.log(`Verified ${report.checks.length} checks; report saved without credentials`)
} finally { await browser.close() }
