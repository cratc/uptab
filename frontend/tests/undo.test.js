import { expect, it, vi } from 'vitest'
import { businessContent, guestBoard } from './helpers.js'

it('删除多张笔记磁贴后撤销，正文、勾选和顺序在刷新后仍保留', async () => {
  const { state, localApi, deleteItems, undoLast } = await guestBoard()
  const before = businessContent(await localApi.exportData())
  const widgets = state.items.filter((item) => item.kind === 'widget')
  // 不预加载 notesByItem，确保快照来自数据源而非界面缓存。
  expect(state.notesByItem).toEqual({})
  expect(await deleteItems(widgets)).toBe(true)
  expect((await localApi.exportData()).notes).toHaveLength(0)
  expect(await undoLast()).toBe(true)
  await vi.advanceTimersByTimeAsync(300)
  await localApi.bootstrap()
  expect(businessContent(await localApi.exportData())).toEqual(before)
})

it('恢复失败保留撤销记录，重试成功才清除', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  await deleteItems([state.items.find((item) => item.kind === 'widget')])
  vi.spyOn(localApi, 'restoreItems').mockRejectedValueOnce(new Error('离线'))
  expect(await undoLast()).toBe(false)
  expect(state.lastRemoved).not.toBeNull()
  await retryFailures()
  expect(state.lastRemoved).toBeNull()
  expect(state.failures).toHaveLength(0)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})

it('接口返回空恢复结果时不提示全部恢复', async () => {
  const { state, localApi, deleteItems, undoLast } = await guestBoard()
  await deleteItems([state.items.find((item) => item.kind === 'widget')])
  vi.spyOn(localApi, 'restoreItems').mockResolvedValue({ items: [], restored: {}, notes: [] })
  expect(await undoLast()).toBe(false)
  expect(state.lastRemoved).not.toBeNull()
  expect(state.toast).not.toMatch(/^已恢复/)
})

it('单独删除文件夹中的书签后撤销仍属于原文件夹', async () => {
  const { state, localApi, deleteItems, undoLast } = await guestBoard()
  const child = state.items.find((item) => item.title === '手册')
  const parent = child.parent_id
  await deleteItems([child])
  expect(await undoLast()).toBe(true)
  await vi.advanceTimersByTimeAsync(300)
  expect((await localApi.bootstrap()).items.find((item) => item.title === '手册').parent_id).toBe(parent)
})

it('同一页连续删除多项后恢复原顺序', async () => {
  const { state, localApi, deleteItems, undoLast } = await guestBoard()
  const page = state.pages.find((one) => one.title === '生活')
  const widget = state.items.find((item) => item.title === '生活待办')
  const bookmark = state.items.find((item) => item.title === '阅读')
  await localApi.moveItem(widget.id, { page_id: page.id, zone: 'grid', before_id: bookmark.id })
  await vi.advanceTimersByTimeAsync(300)
  state.items = (await localApi.bootstrap()).items
  const before = businessContent(await localApi.exportData())
  await deleteItems(state.items.filter((item) => item.page_id === page.id).sort((a, b) => a.sort_order - b.sort_order))
  await undoLast()
  expect(businessContent(await localApi.exportData())).toEqual(before)
})

it('读不到完整笔记快照时不删除任何磁贴', async () => {
  const { state, localApi, deleteItems } = await guestBoard()
  const before = businessContent(await localApi.exportData())
  vi.spyOn(localApi, 'itemSnapshot').mockRejectedValueOnce(new Error('快照读取失败'))
  expect(await deleteItems(state.items.filter((item) => item.kind === 'widget'))).toBe(false)
  expect(businessContent(await localApi.exportData())).toEqual(before)
})

it('部分恢复只保留未恢复的记录，重试不重复恢复成功项', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  await deleteItems(state.items.filter((item) => item.kind === 'widget'))
  const original = localApi.restoreItems.bind(localApi)
  vi.spyOn(localApi, 'restoreItems').mockImplementationOnce(async (data) => {
    const item = data.items[0]
    return original({ items: [item], notes: data.notes.filter((note) => note.item_id === item.id) })
  })
  expect(await undoLast()).toBe(false)
  expect(state.lastRemoved.rows).toHaveLength(1)
  expect(state.toast).toContain('部分')
  await retryFailures()
  expect(state.lastRemoved).toBeNull()
  expect((await localApi.exportData()).notes).toHaveLength(3)
  expect((await localApi.exportData()).items).toHaveLength(6)
})

it('游客撤销完成后立刻重新读取本地存储，恢复内容已经落盘', async () => {
  const { state, localApi, deleteItems, undoLast } = await guestBoard()
  const before = businessContent(await localApi.exportData())
  await deleteItems(state.items.filter((item) => item.kind === 'widget'))
  await vi.advanceTimersByTimeAsync(300)
  expect(await undoLast()).toBe(true)
  await localApi.bootstrap()
  expect(businessContent(await localApi.exportData())).toEqual(before)
})

it('游客撤销写入失败时保留快照并回退内存，重试后完整恢复', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  const before = businessContent(await localApi.exportData())
  await deleteItems(state.items.filter((item) => item.kind === 'widget'))
  await vi.advanceTimersByTimeAsync(300)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError') })
  expect(await undoLast()).toBe(false)
  expect(state.lastRemoved).not.toBeNull()
  expect((await localApi.exportData()).notes).toHaveLength(0)
  await retryFailures()
  await localApi.bootstrap()
  expect(businessContent(await localApi.exportData())).toEqual(before)
})

it('恢复已经落地但响应丢失时，重试不会重复恢复', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  await deleteItems(state.items.filter((item) => item.kind === 'widget'))
  const restore = localApi.restoreItems.bind(localApi)
  vi.spyOn(localApi, 'restoreItems').mockImplementationOnce(async (data) => {
    await restore(data)
    throw new Error('恢复响应丢失')
  })
  expect(await undoLast()).toBe(false)
  await retryFailures()
  expect(state.failures).toHaveLength(0)
  expect((await localApi.exportData()).items).toHaveLength(6)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})
