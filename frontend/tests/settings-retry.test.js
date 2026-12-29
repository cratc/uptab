import { expect, it, vi } from 'vitest'
import { guestBoard } from './helpers.js'

it('连续两次保存失败保留队列，第三次成功才显示全部同步', async () => {
  const { state, localApi, setSetting, retryFailures } = await guestBoard()
  const save = vi.spyOn(localApi, 'saveSettings')
    .mockRejectedValueOnce(new Error('第一次离线'))
    .mockRejectedValueOnce(new Error('第二次离线'))
  setSetting('icon_size', 88)
  await vi.advanceTimersByTimeAsync(400)
  expect(state.saveError).toBe('第一次离线')
  expect(state.failures).toHaveLength(1)
  await retryFailures()
  expect(state.saveError).toBe('第二次离线')
  expect(state.failures).toHaveLength(1)
  expect(state.toast).not.toBe('已全部同步')
  await retryFailures()
  expect(save).toHaveBeenCalledTimes(3)
  expect(state.failures).toHaveLength(0)
  expect(state.saveError).toBe('')
  expect(state.saving).toBe(false)
  expect(state.toast).toBe('已全部同步')
})

it('重试请求进行中保留提示并阻止重复点击', async () => {
  const { state, localApi, setSetting, retryFailures } = await guestBoard()
  let complete
  const save = vi.spyOn(localApi, 'saveSettings').mockRejectedValueOnce(new Error('离线'))
    .mockImplementationOnce(() => new Promise((resolve) => { complete = resolve }))
  setSetting('icon_size', 90)
  await vi.advanceTimersByTimeAsync(400)
  const first = retryFailures()
  expect(state.retrying).toBe(true)
  expect(state.saving).toBe(true)
  expect(state.failures).toHaveLength(1)
  await retryFailures()
  expect(save).toHaveBeenCalledTimes(2)
  complete({ settings: { icon_size: 90 } })
  await first
  expect(state.retrying).toBe(false)
  expect(state.saving).toBe(false)
  expect(state.failures).toHaveLength(0)
})
