import { expect, it, vi } from 'vitest'
import { guestBoard } from './helpers.js'

it('A 成功 B 失败时，A 可撤销且重试只继续 B', async () => {
  const { state, localApi, deleteItems, retryFailures, undoLast } = await guestBoard()
  const target = state.items.filter((item) => item.kind === 'widget')
  const original = localApi.deleteItem.bind(localApi)
  const calls = []
  let fail = true
  vi.spyOn(localApi, 'deleteItem').mockImplementation(async (id) => {
    calls.push(id)
    if (id === target[1].id && fail) { fail = false; throw new Error('离线') }
    return original(id)
  })
  expect(await deleteItems(target)).toBe(false)
  expect(state.lastRemoved?.rows.map((item) => item.id)).toContain(target[0].id)
  await retryFailures()
  expect(calls).toEqual([target[0].id, target[1].id, target[1].id])
  expect(state.failures).toHaveLength(0)
  expect(await undoLast()).toBe(true)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})

it('删除已经落地但响应丢失时，重试能完成且快照仍可恢复', async () => {
  const { state, localApi, deleteItems, retryFailures, undoLast } = await guestBoard()
  const item = state.items.find((one) => one.kind === 'widget')
  const original = localApi.deleteItem.bind(localApi)
  vi.spyOn(localApi, 'deleteItem').mockImplementationOnce(async (id) => {
    await original(id)
    throw new Error('响应丢失')
  })
  expect(await deleteItems([item])).toBe(false)
  await retryFailures()
  expect(state.failures).toHaveLength(0)
  expect(state.items.some((one) => one.id === item.id)).toBe(false)
  expect(await undoLast()).toBe(true)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})

it('先撤销已删除的 A，再重试 B，A 不会再被删除', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  const target = state.items.filter((item) => item.kind === 'widget')
  const original = localApi.deleteItem.bind(localApi)
  vi.spyOn(localApi, 'deleteItem').mockImplementationOnce(original).mockRejectedValueOnce(new Error('B 离线'))
  await deleteItems(target)
  expect(await undoLast()).toBe(true)
  await retryFailures()
  const data = await localApi.exportData()
  expect(data.items.some((item) => item.title === target[0].title)).toBe(true)
  expect(data.items.some((item) => item.title === target[1].title)).toBe(false)
  expect(await undoLast()).toBe(true)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})

it('A 的撤销响应丢失后重试，先确认 A，再完成 B 的删除', async () => {
  const { state, localApi, deleteItems, undoLast, retryFailures } = await guestBoard()
  const target = state.items.filter((item) => item.kind === 'widget')
  const remove = localApi.deleteItem.bind(localApi)
  vi.spyOn(localApi, 'deleteItem').mockImplementationOnce(remove).mockRejectedValueOnce(new Error('B 离线'))
  expect(await deleteItems(target)).toBe(false)

  const restore = localApi.restoreItems.bind(localApi)
  const restoreCalls = vi.spyOn(localApi, 'restoreItems').mockImplementationOnce(async (data) => {
    await restore(data)
    throw new Error('A 撤销响应丢失')
  })
  expect(await undoLast()).toBe(false)
  await retryFailures()

  const data = await localApi.exportData()
  expect(data.items.some((item) => item.title === target[0].title)).toBe(true)
  expect(data.items.some((item) => item.title === target[1].title)).toBe(false)
  expect(restoreCalls.mock.calls[1][0]).toEqual(restoreCalls.mock.calls[0][0])
  expect(state.failures).toHaveLength(0)
  expect(await undoLast()).toBe(true)
  expect((await localApi.exportData()).notes).toHaveLength(3)
})
