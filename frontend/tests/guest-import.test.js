import { expect, it } from 'vitest'
import board from './fixtures/board.json'
import { businessContent, copy } from './helpers.js'

it('游客导入立即展示所有页、文件夹子项和 Dock，刷新与导出保持一致', async () => {
  const { localApi } = await import('../src/data/localSource.js')
  const { state, importData } = await import('../src/store.js')
  await localApi.bootstrap()
  expect(await importData({ text: async () => JSON.stringify(board) })).toBe(true)
  expect(state.pages).toHaveLength(2)
  expect(state.items).toHaveLength(5)
  expect(state.dock).toHaveLength(1)
  const child = state.items.find((item) => item.title === '手册')
  expect(child.parent_id).toBe(state.items.find((item) => item.title === '资料').id)
  const before = copy({ pages: state.pages, items: state.items, dock: state.dock })
  const reloaded = await localApi.bootstrap()
  expect({ pages: reloaded.pages, items: reloaded.items, dock: reloaded.dock }).toEqual(before)
  expect(businessContent(await localApi.exportData())).toEqual(businessContent(board))
})
