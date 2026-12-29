import { expect, it } from 'vitest'
import contract from '../../tests/fixtures/data-source-contract.json'
import { copy } from './helpers.js'

async function emptyBoard(limits) {
  const { localApi: api } = await import('../src/data/localSource.js')
  await api.bootstrap()
  const data = await api.importData(copy(contract.empty))
  if (limits) {
    window.uptabConfig.routes.preset = 'http://uptab.test/preset'
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ limits }) })
    await api.bootstrap()
  }
  return { api, pages: data.pages }
}

it('共享契约：空列表刷新后仍为空', async () => {
  const { api } = await emptyBoard()
  const data = await api.bootstrap()
  expect(data.items).toEqual([])
  expect(data.dock).toEqual([])
  expect((await api.exportData()).notes).toEqual([])
  expect(await api.pages()).toEqual(data.pages)
})

it('共享契约：磁贴、组件和笔记的完整返回形状与规范化', async () => {
  const { api, pages } = await emptyBoard()
  const { item } = await api.createItem({ ...copy(contract.bookmark_input), page_id: pages[0].id })
  const { id, page_id, parent_id, ...fields } = item
  expect(id).not.toBe(0)
  expect(page_id).toBe(pages[0].id)
  expect(parent_id).toBe(0)
  expect(fields).toEqual(contract.bookmark_expected)
  const widget = (await api.createItem({ ...copy(contract.widget_input), page_id: pages[0].id })).item
  expect(widget.payload).toEqual(contract.widget_payload)
  const note = (await api.createNote({ ...copy(contract.note_input), item_id: widget.id })).note
  const { id: noteId, item_id, ...body } = note
  expect(item_id).toBe(widget.id)
  expect(body).toEqual(contract.note_expected)
  await api.updateNote(noteId, { checked: true })
  const snapshot = await api.itemSnapshot(widget.id)
  await api.deleteItem(widget.id)
  const restored = await api.restoreItems(snapshot)
  expect((await api.notes(restored.restored[widget.id])).notes[0]).toMatchObject({ ...contract.note_expected, checked: true })
  const exported = await api.exportData()
  const exportedBookmark = exported.items.find((one) => one.title === contract.bookmark_expected.title)
  expect(exportedBookmark.payload).toEqual(contract.bookmark_expected.payload)
})

it('共享契约：设置的标量类型和未知键', async () => {
  const { api } = await emptyBoard()
  const result = await api.saveSettings(copy(contract.settings_input))
  expect(result.settings).toMatchObject(contract.settings_expected)
  expect(result.settings).not.toHaveProperty('unknown')
})

it('共享契约：文件夹与空组件配置导入导出往返保持完整形状', async () => {
  const { api, pages } = await emptyBoard()
  const a = (await api.createItem({ page_id: pages[0].id, title: 'A', url: 'https://example.org/a' })).item
  const b = (await api.createItem({ page_id: pages[0].id, title: 'B', url: 'https://example.org/b' })).item
  await api.createFolder({ a_id: a.id, b_id: b.id })
  await api.createItem({ page_id: pages[0].id, title: '笔记本', kind: 'widget', payload: { widget_type: 'note' } })
  const exported = await api.exportData()
  expect(exported.items.find((one) => one.kind === 'folder').payload).toEqual(contract.folder_payload)
  expect(exported.items.find((one) => one.kind === 'widget').payload.config).toEqual({})
  await api.importData(copy(exported))
  const { exported_at: beforeTime, ...before } = exported
  const { exported_at: afterTime, ...after } = await api.exportData()
  expect(after).toEqual(before)
})

it('读取旧游客数据时补齐字段形状，保留原始存储直到下一次成功写入', async () => {
  const { api, pages } = await emptyBoard()
  const item = (await api.createItem({ page_id: pages[0].id, title: '旧书签', url: 'https://example.org' })).item
  const saved = JSON.parse(localStorage.getItem('uptab.guest.data'))
  saved.items[0].payload = []
  delete saved.items[0].pos_x
  localStorage.setItem('uptab.guest.data', JSON.stringify(saved))
  const original = localStorage.getItem('uptab.guest.data')
  const loaded = await api.bootstrap()
  expect(loaded.items[0]).toMatchObject({ id: item.id, pos_x: -1, payload: contract.folder_payload })
  expect(localStorage.getItem('uptab.guest.data')).toBe(original)
})

it('共享契约：文件夹换页、移出与自动解散后分组排序一致', async () => {
  const { api, pages } = await emptyBoard()
  const add = async (title) => (await api.createItem({ page_id: pages[0].id, title, url: `https://example.org/${title}` })).item
  const [a, b, c] = [await add('A'), await add('B'), await add('C')]
  const { folder, items: children } = await api.createFolder({ a_id: a.id, b_id: b.id })
  expect(children.map((one) => [one.title, one.sort_order])).toEqual([['A', 0], ['B', 1]])
  const moved = await api.moveItem(folder.id, { page_id: pages[1].id, zone: 'grid' })
  expect(moved.items.filter((one) => one.parent_id === folder.id)).toHaveLength(2)
  await api.moveItem(a.id, { page_id: pages[0].id, parent_id: 0, zone: 'grid', before_id: c.id })
  const last = await api.moveItem(b.id, { page_id: pages[0].id, parent_id: 0, zone: 'grid' })
  expect(last.removed).toEqual([folder.id])
  expect((await api.exportData()).items.map((one) => [one.title, one.sort_order])).toEqual([['A', 0], ['C', 1], ['B', 2]])
})

it('共享契约：解散后书签保留文件夹原位置，排序无空洞', async () => {
  const { api, pages } = await emptyBoard()
  const add = async (title) => (await api.createItem({ page_id: pages[0].id, title, url: `https://example.org/${title}` })).item
  const a = await add('A')
  const b = await add('B')
  await add('C')
  const { folder } = await api.createFolder({ a_id: a.id, b_id: b.id })
  const result = await api.dissolveFolder(folder.id)
  expect(result.items.map((one) => [one.title, one.sort_order])).toEqual([['A', 0], ['B', 1], ['C', 2]])
})

it.each(['create', 'move'])('共享契约：Dock %s 路径都检查上限', async (mode) => {
  const { api, pages } = await emptyBoard({ dock: 1 })
  await api.createItem({ zone: 'dock', title: 'D', url: 'https://example.org/d' })
  const item = (await api.createItem({ page_id: pages[0].id, title: 'A', url: 'https://example.org/a' })).item
  const write = mode === 'create' ? api.createItem({ zone: 'dock', title: 'B', url: 'https://example.org/b' }) : api.moveItem(item.id, { zone: 'dock' })
  await expect(write).rejects.toMatchObject({ code: 'uptab_dock_full' })
  expect((await api.bootstrap()).dock).toHaveLength(1)
})

it.each([
  ['items', 'createItem', 'uptab_items_full'], ['widgets', 'createItem', 'uptab_widgets_full'],
  ['folders', 'createFolder', 'uptab_folders_full'], ['notes', 'createNote', 'uptab_notes_full'],
])('共享契约：%s 创建上限', async (limit, method, code) => {
  const { api, pages } = await emptyBoard()
  const a = (await api.createItem({ page_id: pages[0].id, title: 'A', url: 'https://example.org/a' })).item
  const b = (await api.createItem({ page_id: pages[0].id, title: 'B', url: 'https://example.org/b' })).item
  const widget = (await api.createItem({ page_id: pages[0].id, ...copy(contract.widget_input) })).item
  window.uptabConfig.routes.preset = 'http://uptab.test/preset'
  fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ limits: { [limit]: 0 } }) })
  await api.bootstrap()
  const data = method === 'createFolder' ? { a_id: a.id, b_id: b.id } : method === 'createNote' ? { item_id: widget.id } : { page_id: pages[0].id, ...copy(contract.widget_input) }
  await expect(api[method](data)).rejects.toMatchObject({ code })
})

it('共享契约：禁止无页签磁贴、Dock 组件、嵌套文件夹和书签笔记', async () => {
  const { api, pages } = await emptyBoard()
  await expect(api.createItem({ title: 'A', url: 'https://example.org' })).rejects.toMatchObject({ code: 'uptab_bad_page' })
  await expect(api.createItem({ zone: 'dock', ...copy(contract.widget_input) })).rejects.toMatchObject({ code: 'uptab_dock_bookmark_only' })
  const a = (await api.createItem({ page_id: pages[0].id, title: 'A', url: 'https://example.org/a' })).item
  const b = (await api.createItem({ page_id: pages[0].id, title: 'B', url: 'https://example.org/b' })).item
  await expect(api.createNote({ item_id: a.id })).rejects.toMatchObject({ code: 'uptab_bad_note' })
  const { folder } = await api.createFolder({ a_id: a.id, b_id: b.id })
  await expect(api.moveItem(folder.id, { page_id: pages[0].id, parent_id: folder.id })).rejects.toMatchObject({ code: 'uptab_no_nest' })
})
