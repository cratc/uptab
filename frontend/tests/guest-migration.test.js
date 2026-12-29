import { setImmediate as realImmediate } from 'node:timers'
import { expect, test, vi } from 'vitest'
import { createStore } from '../src/store/createStore.js'
test('unknown snapshot restore reopens and queries its receipt without replay', async () => {
  vi.useRealTimers(); vi.stubGlobal('setImmediate', realImmediate)
  const { ApiError } = await import('../src/api.js')
  const remote = { restoreSnapshot: vi.fn().mockRejectedValue(new ApiError('Lost restore', 0, 'lost', { outcome: 'unknown' })), operation: vi.fn() }
  const store = createStore({ remoteApi: remote, localApi: {} })
  Object.assign(store.state, { user: { id: 20 }, revision: 4 })
  await store.restoreSnapshot(7)
  const id = store.state.importWizard.request.operation_id
  expect(store.state.importWizard.status).toBe('unknown')
  store.closeImport(); await store.recoverPending()
  expect(store.state.importWizard.kind).toBe('restore')
  remote.operation.mockResolvedValue({ operation_id: id, revision: 5, result: { pages: [{ id: 1 }], items: [], dock: [] } })
  await store.reconcileImport()
  expect(remote.restoreSnapshot).toHaveBeenCalledTimes(1)
  expect(remote.operation).toHaveBeenCalledWith(id)
  expect(store.state.importWizard.status).toBe('done')
  store.dispose()
})
test('migration requires confirmation, account changes cancel and unknown results reconcile once', async () => {
  vi.useRealTimers(); vi.stubGlobal('setImmediate', realImmediate)
  const { localApi } = await import('../src/data/localSource.js')
  const guest = await localApi.bootstrap()
  const remote = { previewData: vi.fn().mockResolvedValue({ revision: 2, counts: {}, scope: 'desktop,userlib' }), migrateData: vi.fn(), operation: vi.fn() }
  const store = createStore({ remoteApi: remote, localApi })
  Object.assign(store.state, { user: { id: 10 }, pages: [{ id: 1, title: '账号' }], revision: 2 })
  await store.openGuestMigration()
  expect(remote.migrateData).not.toHaveBeenCalled()
  store.closeImport(); expect(remote.migrateData).not.toHaveBeenCalled()
  await store.openGuestMigration(); await store.previewImport()
  store.state.user = { id: 11 }; await store.commitImport()
  expect(remote.migrateData).not.toHaveBeenCalled()
  store.state.user = { id: 10 }; await store.openGuestMigration(); await store.previewImport()
  const request = store.state.importWizard.request
  const { ApiError } = await import('../src/api.js')
  remote.migrateData.mockRejectedValue(new ApiError('Lost response', 0, 'lost', { outcome: 'unknown' }))
  await store.commitImport()
  expect(store.state.importWizard.status).toBe('unknown')
  await store.commitImport(); expect(remote.migrateData).toHaveBeenCalledTimes(1)
  remote.operation.mockResolvedValue({ operation_id: request.operation_id, revision: 3, result: { pages: [{ id: 1, title: '合并' }], items: [], dock: [] } })
  await store.reconcileImport()
  expect(remote.operation).toHaveBeenCalledWith(request.operation_id)
  expect(store.state.importWizard.status).toBe('done')
  expect((await localApi.bootstrap()).pages).toEqual(guest.pages)
  store.dispose()
})
