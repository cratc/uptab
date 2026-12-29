import { describe, expect, it, vi } from 'vitest'
import board from './fixtures/board.json'
import invalidCases from '../../tests/fixtures/import-cases.json'
import { businessContent, copy, guestBoard } from './helpers.js'

function invalidBoard(testCase) {
  const data = copy(board)
  const path = testCase.path.split('.')
  const key = path.pop()
  const parent = path.reduce((value, part) => value[part], data)
  if (testCase.remove) delete parent[key]
  else parent[key] = copy(testCase.value)
  return data
}

describe('覆盖导入在修改原数据前完成验证', () => {
  it.each(invalidCases)('$name', async (testCase) => {
    const { localApi } = await guestBoard()
    const before = await localApi.exportData()
    const persisted = localStorage.getItem('uptab.guest.data')
    await expect(localApi.importData(invalidBoard(testCase))).rejects.toMatchObject({ code: testCase.code })
    expect(await localApi.exportData()).toEqual(before)
    expect(localStorage.getItem('uptab.guest.data')).toBe(persisted)
  })

  it.each([
    ['items', 5, 'uptab_items_full'], ['import', 5, 'uptab_import_items'],
    ['pages', 1, 'uptab_import_pages'], ['folders', 0, 'uptab_folders_full'],
    ['widgets', 1, 'uptab_widgets_full'], ['dock', 0, 'uptab_dock_full'],
    ['notes', 2, 'uptab_notes_full'],
  ])('导入遵守 %s 上限', async (key, limit, code) => {
    const { localApi } = await guestBoard()
    window.uptabConfig.routes.preset = 'http://uptab.test/preset'
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ limits: { [key]: limit } }) })
    await localApi.bootstrap()
    const before = await localApi.exportData()
    await expect(localApi.importData(copy(board))).rejects.toMatchObject({ code })
    expect(await localApi.exportData()).toEqual(before)
  })

  it('本地存储写入失败时保留原磁贴、笔记与序号，恢复空间后可再导入', async () => {
    const { localApi } = await guestBoard()
    const before = await localApi.exportData()
    const persisted = localStorage.getItem('uptab.guest.data')
    const changed = copy(board)
    changed.pages[0].title = '替换后的页签'
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
    await expect(localApi.importData(changed)).rejects.toMatchObject({ code: 'uptab_local_storage_failed' })
    expect(await localApi.exportData()).toEqual(before)
    expect(localStorage.getItem('uptab.guest.data')).toBe(persisted)
    write.mockRestore()
    expect((await localApi.importData(changed)).imported).toEqual({ pages: 2, items: 6, notes: 3 })
    await localApi.bootstrap()
    expect(businessContent(await localApi.exportData())).toEqual(businessContent(changed))
  })
})

describe('恢复接口遵守引用与配额规则', () => {
  it.each(['missing_type', 'duplicate_note', 'missing_note_id'])('拒绝损坏的恢复快照：%s', async (mode) => {
    const { localApi, state } = await guestBoard()
    const item = state.items.find((one) => one.title === '项目笔记')
    const snapshot = await localApi.itemSnapshot(item.id)
    await localApi.deleteItem(item.id)
    if (mode === 'missing_type') { snapshot.items[0].payload = {}; snapshot.notes = [] }
    if (mode === 'duplicate_note') snapshot.notes.push(copy(snapshot.notes[0]))
    if (mode === 'missing_note_id') delete snapshot.notes[0].id
    const before = await localApi.exportData()
    const stored = localStorage.getItem('uptab.guest.data')
    await expect(localApi.restoreItems(snapshot)).rejects.toMatchObject({ code: mode === 'missing_type' ? 'uptab_bad_restore' : 'uptab_bad_note' })
    expect(await localApi.exportData()).toEqual(before)
    expect(localStorage.getItem('uptab.guest.data')).toBe(stored)
  })

  it.each(['folders', 'widgets', 'dock', 'notes'])('恢复不能绕过 %s 上限', async (kind) => {
    const { localApi, state } = await guestBoard()
    const item = [...state.items, ...state.dock].find((one) => kind === 'folders' ? one.kind === 'folder' :
      kind === 'dock' ? one.zone === 'dock' : one.payload.widget_type === 'note')
    const snapshot = await localApi.itemSnapshot(item.id)
    await localApi.deleteItem(item.id)
    window.uptabConfig.routes.preset = 'http://uptab.test/preset'
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ limits: { [kind]: 0 } }) })
    await localApi.bootstrap()
    const before = await localApi.exportData()
    await expect(localApi.restoreItems(snapshot)).rejects.toMatchObject({ code: `uptab_${kind}_full` })
    expect(await localApi.exportData()).toEqual(before)
  })

  it('恢复不能给普通书签附加不可访问的笔记', async () => {
    const { localApi, state } = await guestBoard()
    const item = state.items.find((one) => one.title === '阅读')
    const snapshot = await localApi.itemSnapshot(item.id)
    await localApi.deleteItem(item.id)
    snapshot.notes = [{ id: -100, item_id: item.id, title: '孤立笔记', content: '正文' }]
    const before = await localApi.exportData()
    await expect(localApi.restoreItems(snapshot)).rejects.toMatchObject({ code: 'uptab_bad_note' })
    expect(await localApi.exportData()).toEqual(before)
  })
})
