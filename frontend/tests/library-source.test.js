import { expect, test, vi } from 'vitest'
import { reactive } from 'vue'
import { createLibrarySourceStore } from '../src/store/library-source.js'

function setup() {
  const item = { id: 7, source: 'library', site_id: 42, title: '我的名字', url: 'https://old.test', icon: 'https://old.test/icon.png', payload: { desc: '旧描述', color: '#fff', margin: 12 } }
  const state = reactive({ user: { id: 1 }, items: [item], dock: [], librarySource: null, busy: false })
  const runtime = { dataEpoch: 0, sessionEpoch: 0, api: { updateItem: vi.fn(async (id, patch) => ({ item: { ...state.items[0], ...patch } })) }, remoteApi: { librarySite: vi.fn(async () => ({ site: { site_id: 42, title: '主站名字', url: 'https://new.test', icon: 'https://new.test/icon.png', desc: '新描述' } })) } }
  const say = vi.fn()
  return { state, runtime, say, ...createLibrarySourceStore({ runtime, state, say }) }
}

test('checking a source never writes and applying selected fields preserves personal values and payload', async () => {
  const store = setup()
  expect(await store.checkLibrarySource(store.state.items[0])).toBe(true)
  expect(store.runtime.api.updateItem).not.toHaveBeenCalled()
  expect(store.state.librarySource.current.title).toBe('我的名字')
  expect(await store.applyLibrarySource(['url', 'desc', 'source', 'site_id'])).toBe(true)
  expect(store.runtime.api.updateItem).toHaveBeenCalledWith(7, { url: 'https://new.test', payload: { desc: '新描述', color: '#fff', margin: 12 } })
  expect(store.state.items[0].title).toBe('我的名字')
  expect(store.state.items[0].icon).toBe('https://old.test/icon.png')
  expect(store.state.librarySource).toBeNull()
})

test('a personal edit made after preview prevents overwriting the bookmark', async () => {
  const store = setup()
  await store.checkLibrarySource(store.state.items[0])
  store.state.items[0].title = '刚修改的名字'
  expect(await store.applyLibrarySource(['title'])).toBe(false)
  expect(store.runtime.api.updateItem).not.toHaveBeenCalled()
  expect(store.state.librarySource.error).toContain('已发生变化')
})

test('an account or data replacement invalidates a pending source update', async () => {
  const store = setup()
  await store.checkLibrarySource(store.state.items[0])
  store.runtime.dataEpoch++
  expect(await store.applyLibrarySource(['url'])).toBe(false)
  expect(store.runtime.api.updateItem).not.toHaveBeenCalled()
  expect(store.state.librarySource).toBeNull()
})

test('late reads cannot replace a newer source preview', async () => {
  const store = setup()
  let resolve
  store.runtime.remoteApi.librarySite.mockImplementationOnce(() => new Promise(done => { resolve = done }))
  const first = store.checkLibrarySource(store.state.items[0])
  store.closeLibrarySource()
  await store.checkLibrarySource(store.state.items[0])
  resolve({ site: { site_id: 42, title: '过时的回应' } })
  await first
  expect(store.state.librarySource.site.title).toBe('主站名字')
})

test('source failure remains an explicit error and never changes or deletes the independent copy', async () => {
  const store = setup()
  store.runtime.remoteApi.librarySite.mockRejectedValue(new Error('主站已撤下'))
  expect(await store.checkLibrarySource(store.state.items[0])).toBe(false)
  expect(store.state.librarySource.error).toBe('主站已撤下')
  expect(store.state.librarySource.loading).toBe(false)
  expect(store.state.items).toHaveLength(1)
  expect(store.state.items[0].url).toBe('https://old.test')
})

test('no selection or an invalid response cannot silently apply source fields', async () => {
  const store = setup()
  await store.checkLibrarySource(store.state.items[0])
  expect(await store.applyLibrarySource([])).toBe(false)
  expect(store.runtime.api.updateItem).not.toHaveBeenCalled()
  store.runtime.api.updateItem.mockResolvedValueOnce({})
  expect(await store.applyLibrarySource(['title'])).toBe(false)
  expect(store.state.librarySource.error).toContain('尚未确认')
  expect(store.state.items[0].title).toBe('我的名字')
})
