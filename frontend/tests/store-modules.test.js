import { afterEach, expect, test, vi } from 'vitest'
import { guestBoard, copy } from './helpers.js'

const instances = []
afterEach(() => instances.splice(0).forEach((store) => store.dispose()))

async function isolated(source) {
  const { createStore } = await import('../src/store/createStore.js')
  const store = createStore({ remoteApi: source, localApi: {}, guest: false })
  instances.push(store)
  return store
}

test('independent store instances keep settings, save timers and failure queues separate', async () => {
  const sourceA = { saveSettings: vi.fn().mockRejectedValue(new Error('offline')) }
  const sourceB = { saveSettings: vi.fn(async (settings) => ({ settings })) }
  const a = await isolated(sourceA)
  const b = await isolated(sourceB)
  a.setSetting('icon_size', 65)
  b.setSetting('icon_size', 90)
  await vi.advanceTimersByTimeAsync(400)
  expect(a.state.settings.icon_size).toBe(65)
  await vi.waitFor(() => expect(a.state.failures).toHaveLength(1))
  expect(b.state.settings.icon_size).toBe(90)
  await vi.waitFor(() => expect(b.state.settingsStatus).toBe('success'))
  expect(b.state.failures).toEqual([])
  sourceA.saveSettings.mockImplementation(async (settings) => ({ settings }))
  await a.retryFailures()
  expect(a.state.failures).toEqual([])
  expect(sourceB.saveSettings).toHaveBeenCalledTimes(1)
})

test('same note IDs in two instances do not share pending saves or drafts', async () => {
  let release
  const pending = new Promise((resolve) => { release = resolve })
  const a = await isolated({ updateNote: vi.fn(() => pending) })
  const b = await isolated({ updateNote: vi.fn(async (id, data) => ({ note: { id, item_id: 10, ...data } })) })
  for (const store of [a, b]) store.state.notesByItem[10] = [{ id: 1, item_id: 10, title: 'before', content: '', checked: false }]
  const saveA = a.saveNote(1, { title: 'A', content: 'draft A', checked: false })
  expect(await b.saveNote(1, { title: 'B', content: 'draft B', checked: true })).toBeTruthy()
  expect(b.state.notesByItem[10][0].content).toBe('draft B')
  expect(a.state.noteDrafts[1].content).toBe('draft A')
  release({ note: { id: 1, item_id: 10, title: 'A', content: 'draft A', checked: false } })
  expect(await saveA).toBeTruthy()
  expect(a.state.notesByItem[10][0].content).toBe('draft A')
  expect(b.state.notesByItem[10][0].content).toBe('draft B')
})

test('disposing one instance cancels its scheduled save without cancelling another', async () => {
  const sourceA = { saveSettings: vi.fn(async (settings) => ({ settings })) }
  const sourceB = { saveSettings: vi.fn(async (settings) => ({ settings })) }
  const a = await isolated(sourceA)
  const b = await isolated(sourceB)
  a.setSetting('icon_size', 50)
  b.setSetting('icon_size', 80)
  a.dispose()
  await vi.advanceTimersByTimeAsync(400)
  expect(sourceA.saveSettings).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(b.state.settingsStatus).toBe('success'))
  expect(sourceB.saveSettings).toHaveBeenCalledTimes(1)
})

test('dragging a folder to another page preserves its child and persisted order', async () => {
  const store = await guestBoard()
  const folder = store.state.items.find((item) => item.kind === 'folder')
  const pageId = store.state.pages[1].id
  expect(await store.handleDrop(folder, { kind: 'page', pageId })).toBe(true)
  expect(store.childrenByParent.value.get(folder.id)[0].page_id).toBe(pageId)
  const saved = await store.localApi.bootstrap()
  expect(saved.items.filter((item) => item.id === folder.id || item.parent_id === folder.id).every((item) => item.page_id === pageId)).toBe(true)
  store.selectPage(pageId)
  expect(store.gridTiles.value.at(-1).id).toBe(folder.id)
})

test('dragging a child onto the grid detaches it and copying to Dock preserves the source', async () => {
  const store = await guestBoard()
  const child = store.state.items.find((item) => item.parent_id)
  expect(await store.handleDrop(child, { kind: 'grid', pageId: child.page_id })).toBe(true)
  const detached = store.state.items.find((item) => item.id === child.id)
  expect(detached.parent_id).toBe(0)
  expect(await store.handleDrop(detached, { kind: 'dock' })).toBe(true)
  const saved = await store.localApi.bootstrap()
  expect(saved.items.find((item) => item.id === child.id)?.zone).toBe('grid')
  const dockCopy = saved.dock.find((item) => item.url === child.url)
  expect(dockCopy.id).not.toBe(child.id)
  expect(dockCopy.parent_id).toBe(0)
})

test('failed drag restores the rendered and persisted board; retry applies the destination', async () => {
  const store = await guestBoard()
  const child = store.state.items.find((item) => item.parent_id)
  const before = copy(store.state.items)
  const beforeExport = await store.localApi.exportData()
  const move = vi.spyOn(store.localApi, 'moveItem').mockRejectedValueOnce(new Error('temporary failure'))
  expect(await store.handleDrop(child, { kind: 'page', pageId: store.state.pages[1].id })).toBe(false)
  expect(copy(store.state.items)).toEqual(before)
  expect((await store.localApi.exportData()).items).toEqual(beforeExport.items)
  expect(store.state.failures).toHaveLength(1)
  await store.retryFailures()
  expect(store.state.failures).toEqual([])
  expect(store.state.items.find((item) => item.id === child.id).page_id).toBe(store.state.pages[1].id)
  expect(move).toHaveBeenCalledTimes(2)
})

test('wallpaper module saves through settings and resolves local wallpaper appearance', async () => {
  const source = { saveSettings: vi.fn(async (settings) => ({ settings })) }
  const store = await isolated(source)
  store.state.customWallpapers = [{ id: 'one', url: 'blob:wallpaper', name: '本地图片' }]
  store.applyCustomWallpaper('one')
  expect(store.state.settings.wallpaper).toBe('local:one')
  expect(store.resolveWallpaperUrl('local:one')).toBe('blob:wallpaper')
  expect(store.hasWallpaper.value).toBe(true)
  await vi.advanceTimersByTimeAsync(400)
  await vi.waitFor(() => expect(source.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ wallpaper: 'local:one' })))
  store.clearWallpaper()
  expect(store.hasWallpaper.value).toBe(false)
})

test('drag merge and dissolve preserve both bookmarks and their page', async () => {
  const store = await guestBoard()
  const child = store.state.items.find((item) => item.parent_id)
  const other = store.state.items.find((item) => item.title === '阅读')
  await store.handleDrop(child, { kind: 'page', pageId: other.page_id })
  const moved = store.state.items.find((item) => item.id === child.id)
  expect(await store.handleDrop(moved, { kind: 'tile', id: other.id, pageId: other.page_id, mode: 'merge' })).toBe(true)
  const parentId = store.state.items.find((item) => item.id === child.id).parent_id
  const folder = store.state.items.find((item) => item.id === parentId)
  expect(new Set(store.childrenByParent.value.get(parentId).map((item) => item.id))).toEqual(new Set([child.id, other.id]))
  expect(await store.dissolveFolder(folder)).toBe(true)
  const saved = await store.localApi.bootstrap()
  for (const id of [child.id, other.id]) {
    expect(saved.items.find((item) => item.id === id)).toMatchObject({ parent_id: 0, page_id: other.page_id })
  }
  expect(saved.items.some((item) => item.id === parentId)).toBe(false)
})

test('free-layout drag reorders existing slots while keeping note associations', async () => {
  const store = await guestBoard()
  const tile = store.state.items.find((item) => item.title === '项目笔记')
  const notes = await store.localApi.notes(tile.id)
  store.state.settings.layout_mode = 'free'
  store.state.gridCols = 6
  expect(await store.handleDrop(tile, { kind: 'grid', pageId: tile.page_id, k: 0 })).toBe(true)
  const saved = await store.localApi.bootstrap()
  expect(saved.items.find((item) => item.id === tile.id)).toMatchObject({ pos_x: 0, pos_y: 0 })
  expect(await store.localApi.notes(tile.id)).toEqual(notes)
})
