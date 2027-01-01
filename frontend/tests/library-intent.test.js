import { expect, test, vi } from 'vitest'

async function mountIntent() {
  const { createApp, reactive, nextTick } = await import('vue')
  const state = reactive({ booted: true, booting: false, user: null, pages: [{ id: -1, title: '主页' }, { id: -2, title: '工作' }], currentPageId: -1, marketPageId: -1, busy: false })
  const addLibrarySite = vi.fn(async () => true)
  const librarySite = vi.fn(async () => ({ site: { site_id: 42, title: '主站网站', url: 'https://example.test', desc: '说明' } }))
  vi.doMock('../src/store.js', () => ({ state, addLibrarySite }))
  vi.doMock('../src/api.js', () => ({ api: { librarySite } }))
  const Component = (await import('../src/market/LibraryIntent.vue')).default
  const root = document.createElement('div'); document.body.appendChild(root)
  const app = createApp(Component); app.directive('dialog-focus', {}); app.mount(root)
  await Promise.resolve(); await nextTick()
  return { app, root, state, addLibrarySite, librarySite, nextTick }
}

test('a link from the main site only adds after explicit confirmation and uses the selected page', async () => {
  window.history.replaceState(null, '', '/?uptab_site=42&keep=yes#hash')
  const view = await mountIntent()
  try {
    expect(view.librarySite).toHaveBeenCalledWith(42)
    expect(view.addLibrarySite).not.toHaveBeenCalled()
    expect(view.root.textContent).toContain('游客模式')
    const select = view.root.querySelector('select'); select.value = '-2'; select.dispatchEvent(new Event('change'))
    await view.nextTick()
    view.root.querySelector('button.primary').click()
    await Promise.resolve(); await view.nextTick()
    expect(view.addLibrarySite).toHaveBeenCalledTimes(1)
    expect(view.state.marketPageId).toBe(-2)
    expect(location.search).toBe('?keep=yes')
    expect(location.hash).toBe('#hash')
    expect(view.root.textContent).toBe('')
  } finally { view.app.unmount() }
})

test('cancelling the main-site intent does not create any bookmark', async () => {
  window.history.replaceState(null, '', '/?uptab_site=42')
  const view = await mountIntent()
  try {
    view.root.querySelector('button[aria-label="取消添加网站"]').click()
    await view.nextTick()
    expect(view.addLibrarySite).not.toHaveBeenCalled()
    expect(location.search).toBe('')
    expect(view.root.textContent).toBe('')
  } finally { view.app.unmount() }
})

test('invalid site parameters are ignored without fetching or writing', async () => {
  window.history.replaceState(null, '', '/?uptab_site=https://other.test')
  const view = await mountIntent()
  try {
    expect(view.librarySite).not.toHaveBeenCalled()
    expect(view.addLibrarySite).not.toHaveBeenCalled()
    expect(view.root.textContent).toBe('')
  } finally { view.app.unmount() }
})

test('an unconfirmed add cannot be submitted repeatedly from the same intent', async () => {
  window.history.replaceState(null, '', '/?uptab_site=42')
  const view = await mountIntent()
  try {
    view.addLibrarySite.mockResolvedValueOnce(false)
    view.root.querySelector('button.primary').click()
    await Promise.resolve(); await view.nextTick()
    expect(view.root.querySelector('button.primary').disabled).toBe(true)
    view.root.querySelector('button.primary').click()
    await Promise.resolve(); await view.nextTick()
    expect(view.addLibrarySite).toHaveBeenCalledTimes(1)
    expect(view.root.textContent).toContain('核对目标桌面')
  } finally { view.app.unmount() }
})
