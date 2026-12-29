import { expect, it, vi } from 'vitest'
import { guestBoard } from './helpers.js'

const cases = [
  ['设置', (api) => () => api.saveSettings({ icon_size: 92 })],
  ['新建页签', (api) => () => api.createPage({ title: '新页签' })],
  ['修改页签', (api, state) => () => api.updatePage(state.pages[0].id, { title: '改名' })],
  ['删除页签及笔记', (api, state) => () => api.deletePage(state.pages[0].id)],
  ['页签排序', (api, state) => () => api.movePage(state.pages[0].id, 'down')],
  ['创建磁贴', (api, state) => () => api.createItem({ page_id: state.pages[0].id, title: '新书签', url: 'https://example.org/new' })],
  ['修改磁贴', (api, state) => () => api.updateItem(state.items[0].id, { title: '磁贴改名' })],
  ['移动磁贴', (api, state) => () => api.moveItem(state.items.find((row) => row.title === '阅读').id, { page_id: state.pages[0].id, zone: 'grid' })],
  ['自由布局', (api, state) => () => api.layoutItems({ page_id: state.pages[0].id, cols: 5 })],
  ['解散文件夹', (api, state) => () => api.dissolveFolder(state.items.find((row) => row.kind === 'folder').id)],
  ['创建笔记', (api, state) => () => api.createNote({ item_id: state.items.find((row) => row.title === '项目笔记').id, content: '内容' })],
  ['修改笔记', async (api, state) => {
    const note = (await api.notes(state.items.find((row) => row.title === '项目笔记').id)).notes[0]
    return () => api.updateNote(note.id, { content: '修改后的正文' })
  }],
  ['删除笔记', async (api, state) => {
    const note = (await api.notes(state.items.find((row) => row.title === '项目笔记').id)).notes[0]
    return () => api.deleteNote(note.id)
  }],
]

it.each(cases)('%s 写入失败不报告成功，保留原数据并可重试', async (_, prepare) => {
  const { localApi, state } = await guestBoard()
  const run = await prepare(localApi, state)
  const before = await localApi.exportData()
  const persisted = localStorage.getItem('uptab.guest.data')
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage full', 'QuotaExceededError')
  })
  await expect(run()).rejects.toMatchObject({ code: 'uptab_local_storage_failed' })
  expect(await localApi.exportData()).toEqual(before)
  expect(localStorage.getItem('uptab.guest.data')).toBe(persisted)
  write.mockRestore()
  await run()
  const saved = await localApi.exportData()
  expect(localStorage.getItem('uptab.guest.data')).not.toBe(persisted)
  await localApi.bootstrap()
  expect(await localApi.exportData()).toEqual(saved)
})

it('相邻本地写入独立提交，后一次失败不回滚前一次已保存的结果', async () => {
  const { localApi } = await guestBoard()
  const write = Storage.prototype.setItem
  let attempts = 0
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (...args) {
    if (++attempts === 2) throw new DOMException('Storage full', 'QuotaExceededError')
    return write.apply(this, args)
  })
  const results = await Promise.allSettled([
    localApi.createPage({ title: '第一份' }), localApi.createPage({ title: '第二份' }),
  ])
  expect(results.map((one) => one.status)).toEqual(['fulfilled', 'rejected'])
  await localApi.bootstrap()
  const data = await localApi.exportData()
  expect(data.pages.map((one) => one.title)).toContain('第一份')
  expect(data.pages.map((one) => one.title)).not.toContain('第二份')
})
