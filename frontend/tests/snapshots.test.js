import { expect, test, vi } from 'vitest'
import board from './fixtures/board.json'
test('guest snapshot restores desktop with notes, preserves settings and retains five points', async () => {
  vi.useRealTimers()
  const { localApi } = await import('../src/data/localSource.js')
  await localApi.bootstrap()
  await localApi.importData(board)
  const old = await localApi.exportData(), snap = await localApi.createSnapshot('desktop')
  const state = await localApi.bootstrap()
  await localApi.createItem({ page_id: state.pages[0].id, title: '后加', url: 'https://new.example' })
  await localApi.saveSettings({ icon_size: 72 })
  const request = { operation_id: 'local-restore-0001', expected_revision: (await localApi.bootstrap()).revision }
  await localApi.restoreSnapshot(snap.id, request)
  expect((await localApi.exportData()).items).toEqual(old.items)
  expect((await localApi.exportData()).notes).toEqual(old.notes)
  expect((await localApi.bootstrap()).settings.icon_size).toBe(72)
  for (let i = 0; i < 6; i++) await localApi.createSnapshot('desktop')
  expect((await localApi.snapshots()).snapshots).toHaveLength(5)
})
test('failed IndexedDB recovery point prevents destructive guest import', async () => {
  vi.useRealTimers()
  const { localApi } = await import('../src/data/localSource.js')
  await localApi.bootstrap()
  const before = await localApi.exportData()
  vi.spyOn(localApi, 'createSnapshot').mockRejectedValue(new Error('Snapshot storage failed'))
  await expect(localApi.importData(board)).rejects.toThrow('Snapshot storage failed')
  expect((await localApi.exportData()).items).toEqual(before.items)
})
