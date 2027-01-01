import { afterEach, expect, test, vi } from 'vitest'

const scopes = []
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const result = (page = 1, version = 'v1', title = '网站') => ({
  items: [{ site_id: page, title, url: 'https://example.com' }],
  page, pages: 3, total: 90, version,
})

test('打开仓库接管同页在途预取，避免中止后重复请求', async () => {
  const pending = deferred()
  const { api, state, store } = await fixture({ librarySites: vi.fn(() => pending.promise) })
  store.prepareMarket()
  await vi.advanceTimersByTimeAsync(150)
  const signal = api.librarySites.mock.calls[0][1].signal
  const read = store.loadSites({ page: 1 })
  expect(signal.aborted).toBe(false)
  expect(api.librarySites).toHaveBeenCalledTimes(1)
  pending.resolve(result())
  expect(await read).toBe(true)
  expect(state.sites[0].title).toBe('网站')
})

test('当前页超过十分钟也不继续显示过期内容', async () => {
  const { api, state, store } = await fixture()
  await store.loadSites()
  const pending = deferred()
  api.librarySites.mockReturnValueOnce(pending.promise)
  await vi.advanceTimersByTimeAsync(10 * 60000 + 1)
  const read = store.loadSites()
  expect(state.sites).toEqual([])
  expect(state.sitesLoading).toBe(true)
  pending.resolve(result(1, 'v1', '重新读取'))
  expect(await read).toBe(true)
  expect(state.sites[0].title).toBe('重新读取')
})

async function fixture(overrides = {}) {
  const { effectScope } = await import('vue')
  const { createState } = await import('../src/store/state.js')
  const { createMarketStore } = await import('../src/store/market.js')
  const api = {
    librarySites: vi.fn(async ({ page }) => result(page)),
    libraryCategories: vi.fn(async () => ({ categories: [], available: true, version: 'v1' })),
    ...overrides,
  }
  const state = createState(), scope = effectScope()
  scopes.push(scope)
  const store = scope.run(() => createMarketStore({ runtime: { api }, state, say: vi.fn(), queueRetry: vi.fn() }))
  return { api, state, store, scope }
}

test('切换分类立即中止旧请求，旧响应晚到也不会覆盖新条件和结果', async () => {
  const old = deferred(), current = deferred()
  const { api, state, store } = await fixture({ librarySites: vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise) })
  const first = store.loadSites({ term: 1, search: '旧词' })
  const oldSignal = api.librarySites.mock.calls[0][1].signal
  const second = store.loadSites({ term: 2, search: '新词' })
  expect(oldSignal.aborted).toBe(true)
  expect(state.sitesGroup).toEqual({ term: 2, search: '新词' })
  current.resolve(result(1, 'v1', '新结果'))
  expect(await second).toBe(true)
  old.resolve(result(1, 'v1', '旧结果'))
  expect(await first).toBe(false)
  expect(state.sites[0].title).toBe('新结果')
  expect(state.sitesLoading).toBe(false)
})

test('相同列表和分类请求合并，空分类也会命中缓存', async () => {
  const pending = deferred(), categories = deferred()
  const { api, state, store } = await fixture({ librarySites: vi.fn(() => pending.promise), libraryCategories: vi.fn(() => categories.promise) })
  const first = store.loadSites({ term: 3, search: '  example  ' })
  const second = store.loadSites({ term: 3, search: 'example' })
  expect(first).toBe(second)
  expect(api.librarySites).toHaveBeenCalledTimes(1)
  const catFirst = store.loadCategories(), catSecond = store.loadCategories()
  expect(catFirst).toBe(catSecond)
  categories.resolve({ categories: [], available: true, version: 'v1' })
  pending.resolve(result())
  await Promise.all([first, catFirst])
  await store.loadCategories()
  expect(state.categoriesLoaded).toBe(true)
  expect(api.libraryCategories).toHaveBeenCalledTimes(1)
})

test('翻回已访问页和空搜索结果直接使用缓存', async () => {
  const { api, state, store } = await fixture({ librarySites: vi.fn(async ({ page, search }) => search === '不存在' ? { items: [], page, pages: 0, total: 0, version: 'v1' } : result(page)) })
  await store.loadSites({ page: 1 })
  await store.gotoSitesPage(2)
  await store.gotoSitesPage(1)
  expect(api.librarySites).toHaveBeenCalledTimes(2)
  expect(state.sitesPage).toBe(1)
  await store.loadSites({ search: '不存在' })
  await store.loadSites({ search: '' })
  await store.loadSites({ search: '不存在' })
  expect(api.librarySites).toHaveBeenCalledTimes(3)
  expect(state.sites).toEqual([])
  expect(state.sitesLoaded).toBe(true)
  expect(state.sitesLoading).toBe(false)
})

test('缓存过期时先显示旧内容，再在后台更新', async () => {
  const { api, state, store } = await fixture()
  await store.loadSites()
  const updatedAt = state.sitesUpdatedAt
  await vi.advanceTimersByTimeAsync(60001)
  const pending = deferred()
  api.librarySites.mockReturnValueOnce(pending.promise)
  const refresh = store.loadSites()
  expect(state.sites[0].title).toBe('网站')
  expect(state.sitesRefreshing).toBe(true)
  expect(state.sitesLoading).toBe(false)
  pending.resolve(result(1, 'v1', '新网站'))
  await refresh
  expect(state.sites[0].title).toBe('新网站')
  expect(state.sitesUpdatedAt).toBeGreaterThan(updatedAt)
  expect(state.sitesRefreshing).toBe(false)
})

test('超过十分钟的历史页面不再作为有效缓存展示', async () => {
  const { api, state, store } = await fixture()
  await store.loadSites({ term: 1 })
  await store.loadSites({ term: 2 })
  await vi.advanceTimersByTimeAsync(10 * 60000 + 1)
  const pending = deferred()
  api.librarySites.mockReturnValueOnce(pending.promise)
  const refresh = store.loadSites({ term: 1 })
  expect(state.sites).toEqual([])
  expect(state.sitesLoading).toBe(true)
  pending.resolve(result())
  await refresh
})

test('页面缓存容量有限，保留最近访问的二十四组条件', async () => {
  const { api, store } = await fixture()
  for (let term = 1; term <= 25; term++) await store.loadSites({ term })
  await store.loadSites({ term: 2 })
  expect(api.librarySites).toHaveBeenCalledTimes(25)
  await store.loadSites({ term: 1 })
  expect(api.librarySites).toHaveBeenCalledTimes(26)
})

test('主站版本变化后清除所有旧页面缓存', async () => {
  const { api, state, store } = await fixture()
  await store.loadSites({ page: 1 })
  await store.loadSites({ page: 2 })
  api.libraryCategories.mockResolvedValueOnce({ categories: [], available: true, version: 'v2' })
  await store.loadCategories({ force: true })
  expect(state.libraryVersion).toBe('v2')
  api.librarySites.mockImplementation(async ({ page }) => result(page, 'v2', '新版'))
  await store.loadSites({ page: 1 })
  await store.loadSites({ page: 2 })
  expect(api.librarySites).toHaveBeenCalledTimes(4)
  expect(state.sites[0].title).toBe('新版')
})

test('列表已更新后旧分类才返回时保持新版本，并重新读取分类', async () => {
  const oldCategories = deferred(), freshCategories = deferred()
  const { api, state, store } = await fixture()
  await store.loadCategories()
  await store.loadSites()
  state.marketOpen = true
  api.libraryCategories.mockReturnValueOnce(oldCategories.promise).mockReturnValueOnce(freshCategories.promise)
  const categoriesRequest = store.loadCategories({ force: true })
  api.librarySites.mockResolvedValueOnce(result(1, 'v2', '主站新内容'))
  await store.loadSites({ force: true })
  expect(state.libraryVersion).toBe('v2')
  oldCategories.resolve({ categories: [{ id: 1, name: '旧分类' }], available: true, version: 'v1' })
  await Promise.resolve()
  expect(api.libraryCategories).toHaveBeenCalledTimes(3)
  expect(state.libraryVersion).toBe('v2')
  expect(state.categories).toEqual([])
  freshCategories.resolve({ categories: [{ id: 2, name: '新分类' }], available: true, version: 'v2' })
  expect(await categoriesRequest).toBe(true)
  expect(state.libraryVersion).toBe('v2')
  expect(state.categories.map((cat) => cat.name)).toEqual(['新分类'])
})

test('分类已更新后旧列表与重读仍为旧版时拒绝回退，后续重试可获取新列表', async () => {
  const oldSites = deferred()
  const { api, state, store } = await fixture()
  await store.loadCategories()
  await store.loadSites()
  state.marketOpen = true
  api.librarySites.mockReturnValueOnce(oldSites.promise).mockResolvedValueOnce(result(1, 'v1', '过期回包'))
  const sitesRequest = store.loadSites({ force: true })
  api.libraryCategories.mockResolvedValueOnce({ categories: [{ id: 2, name: '新分类' }], available: true, version: 'v2' })
  await store.loadCategories({ force: true })
  expect(state.libraryVersion).toBe('v2')
  oldSites.resolve(result(1, 'v1', '过期回包'))
  expect(await sitesRequest).toBe(false)
  expect(api.librarySites).toHaveBeenCalledTimes(3)
  expect(state.libraryVersion).toBe('v2')
  expect(state.sites[0].title).toBe('网站')
  expect(state.sitesError).toContain('正在更新')
  api.librarySites.mockResolvedValueOnce(result(1, 'v2', '重试后的新内容'))
  expect(await store.loadSites({ force: true })).toBe(true)
  expect(state.libraryVersion).toBe('v2')
  expect(state.sites[0].title).toBe('重试后的新内容')
  expect(state.sitesError).toBe('')
})

test('后台更新失败保留上次内容，切条件失败保留目标条件并可以重试', async () => {
  const { api, state, store } = await fixture()
  await store.loadSites()
  api.librarySites.mockRejectedValueOnce(new Error('网络断开'))
  expect(await store.loadSites({ force: true })).toBe(false)
  expect(state.sites[0].title).toBe('网站')
  expect(state.sitesError).toBe('网络断开')
  api.librarySites.mockRejectedValueOnce(new Error('暂时不可用'))
  await store.loadSites({ term: 9, search: '设计' })
  expect(state.sitesGroup).toEqual({ term: 9, search: '设计' })
  expect(state.sites).toEqual([])
  await store.loadSites({ force: true })
  expect(api.librarySites.mock.lastCall[0]).toEqual({ term: 9, search: '设计', page: 1, per_page: 30 })
  expect(state.sitesError).toBe('')
})

test('关闭仓库中止当前列表，销毁store中止所有读取且拒绝后续读取', async () => {
  const sites = deferred(), cats = deferred()
  const { api, state, store, scope } = await fixture({ librarySites: vi.fn(() => sites.promise), libraryCategories: vi.fn(() => cats.promise) })
  const pending = store.loadSites()
  const sitesSignal = api.librarySites.mock.lastCall[1].signal
  store.closeMarket()
  expect(sitesSignal.aborted).toBe(true)
  expect(state.sitesLoading).toBe(false)
  sites.resolve(result())
  expect(await pending).toBe(false)
  expect(state.sites).toEqual([])
  const categoryPending = store.loadCategories()
  const categorySignal = api.libraryCategories.mock.lastCall[0].signal
  scope.stop()
  expect(categorySignal.aborted).toBe(true)
  cats.resolve({ categories: [{ id: 1, name: '旧数据' }], version: 'v1' })
  expect(await categoryPending).toBe(false)
  expect(state.categories).toEqual([])
  expect(await store.loadSites()).toBe(false)
  expect(await store.loadCategories()).toBe(false)
})

test('空闲时预取下一页，翻页直接使用预取缓存', async () => {
  const { api, state, store } = await fixture()
  state.marketOpen = true
  await store.loadSites({ page: 1 })
  await vi.advanceTimersByTimeAsync(699)
  expect(api.librarySites).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(api.librarySites).toHaveBeenCalledTimes(2)
  expect(api.librarySites.mock.lastCall[0].page).toBe(2)
  expect(state.sitesPage).toBe(1)
  await store.gotoSitesPage(2)
  expect(api.librarySites).toHaveBeenCalledTimes(2)
  expect(state.sitesPage).toBe(2)
})

test.each([{ saveData: true }, { effectiveType: '2g' }])('省流量或弱网 %j 不进行意图预取和下一页预取', async (connection) => {
  vi.stubGlobal('navigator', { connection })
  const { api, state, store } = await fixture()
  store.prepareMarket()
  await vi.advanceTimersByTimeAsync(1000)
  expect(api.librarySites).not.toHaveBeenCalled()
  state.marketOpen = true
  await store.loadSites()
  await vi.advanceTimersByTimeAsync(1000)
  expect(api.librarySites).toHaveBeenCalledTimes(1)
})

test('首次打开前可预取当前条件，关闭后不会触发已排队预取', async () => {
  const { api, state, store } = await fixture()
  state.sitesGroup = { term: 6, search: '工具' }
  store.prepareMarket()
  await vi.advanceTimersByTimeAsync(150)
  expect(api.librarySites.mock.lastCall[0]).toEqual({ term: 6, search: '工具', page: 1, per_page: 30 })
  expect(state.sites).toEqual([])
  await store.loadSites()
  expect(api.librarySites).toHaveBeenCalledTimes(1)
  state.marketOpen = true
  await store.loadSites({ page: 2 })
  store.closeMarket()
  await vi.advanceTimersByTimeAsync(1000)
  expect(api.librarySites).toHaveBeenCalledTimes(2)
})
