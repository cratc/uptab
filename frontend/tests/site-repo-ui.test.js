import { afterEach, expect, test, vi } from 'vitest'

const mounted = []
afterEach(() => {
  mounted.splice(0).forEach((app) => app.unmount())
  vi.doUnmock('../src/store.js')
})

async function render(overrides = {}) {
  const { reactive, createApp, nextTick } = await import('vue')
  const state = reactive({
    sitesGroup: { term: 0, search: '' }, sites: [], sitesPage: 1, sitesPages: 1,
    sitesTotal: 0, sitesLoading: false, sitesRefreshing: false, sitesError: '',
    categories: [], categoriesLoading: false, categoriesRefreshing: false, categoriesError: '',
    sitesScrollTop: 0, sitesUpdatedAt: 0, libraryAvailable: true, busy: false,
    ...overrides,
  })
  const store = { state, loadSites: vi.fn(async () => {}), loadCategories: vi.fn(async () => {}), gotoSitesPage: vi.fn(), addLibrarySite: vi.fn() }
  vi.doMock('../src/store.js', () => store)
  const { default: SiteRepo } = await import('../src/market/SiteRepo.vue')
  const panel = document.createElement('section')
  panel.className = 'market__panel'
  const root = document.createElement('div')
  panel.append(root)
  document.body.append(panel)
  const app = createApp(SiteRepo)
  app.mount(root)
  mounted.push(app)
  await nextTick()
  await nextTick()
  return { ...store, root, panel, app, nextTick }
}

test('重新打开恢复搜索条件、页码与列表滚动，搜索不会重置为全部', async () => {
  const view = await render({ sitesGroup: { term: 8, search: '工具' }, sitesPage: 3, sitesScrollTop: 260 })
  expect(view.root.querySelector('input').value).toBe('工具')
  expect(view.loadSites).toHaveBeenCalledWith({ term: 8, search: '工具', page: 3 })
  expect(view.panel.scrollTop).toBe(260)
  view.panel.scrollTop = 420
  view.panel.dispatchEvent(new Event('scroll'))
  expect(view.state.sitesScrollTop).toBe(420)
})

test('失败状态提供明确重试入口，不会伪装为空分类', async () => {
  const view = await render({ sitesError: '网络连接中断', categoriesError: '分类暂时不可用', sitesGroup: { term: 4, search: '设计' } })
  expect(view.root.textContent).toContain('网站加载失败')
  expect(view.root.textContent).toContain('分类加载失败')
  expect(view.root.textContent).not.toContain('没有匹配的网址')
  const buttons = [...view.root.querySelectorAll('button')]
  buttons.find((button) => button.textContent === '重新加载').click()
  expect(view.loadSites).toHaveBeenLastCalledWith({ term: 4, search: '设计', page: 1, force: true })
  buttons.find((button) => button.textContent === '重试分类').click()
  expect(view.loadCategories).toHaveBeenCalledWith({ force: true })
})

test('子分类保留父分类上下文，选择父分类可返回整棵分类树', async () => {
  const view = await render({ categories: [{ id: 10, name: '设计', children: [{ id: 11, name: '配色', children: [{ id: 12, name: '渐变' }] }] }], sitesGroup: { term: 12, search: '颜色' } })
  expect(view.root.querySelector('[aria-label="网站分类"] .is-on').textContent.trim()).toBe('设计')
  const children = view.root.querySelector('[aria-label="设计的子分类"]')
  expect(children.textContent).toContain('配色 / 渐变')
  expect(children.querySelector('.is-on').textContent).toBe('配色 / 渐变')
  children.querySelector('button').click()
  expect(view.loadSites).toHaveBeenLastCalledWith({ term: 10, search: '颜色', page: 1 })
  expect(view.state.sitesScrollTop).toBe(0)
})

test('首次读取显示骨架；刷新期间保留内容并显示主站更新状态', async () => {
  const view = await render({ sitesLoading: true })
  expect(view.root.querySelector('[aria-label="正在加载网站仓库"]')).not.toBeNull()
  view.state.sitesLoading = false
  view.state.sitesRefreshing = true
  view.state.sites = [{ site_id: 1, title: '配色站', url: 'https://example.com', detail_url: '/sites/1' }]
  await view.nextTick()
  expect(view.root.textContent).toContain('正在检查主站更新')
  expect(view.root.querySelector('.card__title').textContent).toBe('配色站')
  const links = [...view.root.querySelectorAll('.card__links a')]
  expect(links.map((link) => link.href)).toEqual(['https://example.com/', 'http://uptab.test/sites/1'])
  expect(links.every((link) => link.rel.includes('noopener'))).toBe(true)
  view.root.querySelector('.card__add').click()
  expect(view.addLibrarySite).toHaveBeenCalledWith(view.state.sites[0])
})

test('中文输入完成后才触发防抖搜索，危险链接不会显示', async () => {
  const view = await render({ sites: [{ site_id: 1, title: '错误链接', url: 'javascript:alert(1)', detail_url: 'data:text/html,test' }] })
  const input = view.root.querySelector('input')
  view.loadSites.mockClear()
  input.dispatchEvent(new Event('compositionstart'))
  input.value = '设计'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await vi.advanceTimersByTimeAsync(400)
  expect(view.loadSites).not.toHaveBeenCalled()
  input.dispatchEvent(new Event('compositionend'))
  await vi.advanceTimersByTimeAsync(320)
  expect(view.loadSites).toHaveBeenCalledWith({ term: 0, search: '设计', page: 1 })
  expect(view.root.querySelector('.card__links a')).toBeNull()
  expect(view.root.querySelector('.card__add').disabled).toBe(true)
})

test('防抖搜索未提交时翻页会先提交新词，输入和结果保持一致', async () => {
  const view = await render({ sites: [{ site_id: 1, title: '网站', url: 'https://example.com' }], sitesPages: 3 })
  const input = view.root.querySelector('input')
  input.value = '新关键词'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  view.root.querySelector('.pager__step:last-child').click()
  expect(view.loadSites).toHaveBeenLastCalledWith({ term: 0, search: '新关键词', page: 1 })
  expect(view.gotoSitesPage).not.toHaveBeenCalled()
  const calls = view.loadSites.mock.calls.length
  await vi.advanceTimersByTimeAsync(400)
  expect(view.loadSites).toHaveBeenCalledTimes(calls)
})
