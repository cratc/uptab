import { it, expect, vi } from 'vitest'
import { guestBoard, jsonResponse } from './helpers.js'

it('wallpaper favorites and categories use the remapped image references after restore', async () => {
  const { remapWallpaperSettings } = await import('../src/data/wallpaperReferences.js')
  const settings = { wallpaper: 'asset:image', wall_favorites: '["asset:image"]', wall_categories: '{"asset:image":"nature"}' }
  remapWallpaperSettings(settings, new Map([['asset:image','local:restored']]))
  expect(settings).toEqual({ wallpaper: 'local:restored', wall_favorites: '["local:restored"]', wall_categories: '{"local:restored":"nature"}' })
})

it('ordinary writes send the latest confirmed revision and a changed identity cancels queued writes', async () => {
  const { api, setVersionContext } = await import('../src/api.js')
  let revision = 8, release
  const fetcher = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { release = resolve }))
    .mockResolvedValueOnce(jsonResponse({ settings: { icon_size: 92 }, revision: 10 }))
  vi.stubGlobal('fetch', fetcher)
  setVersionContext({ revision: () => revision, blocked: () => false, confirm: (r) => { revision = r }, fail: () => {} })
  const first = api.saveSettings({ icon_size: 80 }), second = api.saveSettings({ icon_size: 92 })
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
  expect(new Headers(fetcher.mock.calls[0][1].headers).get('X-Uptab-Revision')).toBe('8')
  release(jsonResponse({ settings: { icon_size: 80 }, revision: 9 }))
  await Promise.all([first, second])
  expect(new Headers(fetcher.mock.calls[1][1].headers).get('X-Uptab-Revision')).toBe('9')
  expect(revision).toBe(10)
  const queued = api.saveSettings({ icon_size: 93 })
  setVersionContext(null)
  await expect(queued).rejects.toMatchObject({ status: 409 })
  expect(fetcher).toHaveBeenCalledTimes(2)
})

it('800 item guest restore is receipt-backed, rejects replay changes and rolls back on localStorage failure', async () => {
  const s = await guestBoard(), data = await s.localApi.backupData()
  data.items = Array.from({ length: 800 }, (_, i) => ({ kind: 'bookmark', title: 'b'+i, url: 'https://example.com/'+i, zone: 'grid', page_index: 0, parent_index: -1 }))
  data.notes = []
  const request = { data, operation_id: 'full-restore-800-001', expected_revision: (await s.localApi.bootstrap()).revision }
  const result = await s.localApi.restoreBackup(request)
  expect(result.status).toBe('confirmed')
  expect(await s.localApi.operation(request.operation_id)).toEqual(result)
  expect(await s.localApi.restoreBackup(request)).toEqual(result)
  expect((await s.localApi.exportData()).items).toHaveLength(800)
  const before = await s.localApi.exportData()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
  data.settings.icon_size = 99
  await expect(s.localApi.restoreBackup({ data, operation_id: 'full-restore-quota-002', expected_revision: result.revision })).rejects.toThrow()
  expect((await s.localApi.exportData()).items).toEqual(before.items)
  await expect(s.localApi.operation('full-restore-quota-002')).rejects.toMatchObject({ status: 404 })
})

it('full guest snapshots protect their local images from gallery deletion', async () => {
  const s = await guestBoard()
  const { putWallpaper, listWallpapers } = await import('../src/data/wallpaperStore.js')
  await putWallpaper({ id: 'protected', blob: new Blob(['image']), name: 'protected' })
  await s.localApi.saveSettings({ wallpaper: 'local:protected' })
  await s.localApi.createSnapshot('full')
  await s.localApi.saveSettings({ wallpaper: '' })
  expect(await s.removeCustomWallpaper('protected')).toBe(false)
  expect(await listWallpapers()).toHaveLength(1)
})

it('settings drafts persist before save and clear only after confirmation', async () => {
  const s = await guestBoard(), { listDrafts } = await import('../src/data/draftStore.js')
  vi.spyOn(s.localApi, 'saveSettings').mockRejectedValueOnce(new Error('offline'))
  s.setSetting('icon_size', 98)
  await vi.advanceTimersByTimeAsync(400)
  await vi.waitFor(() => expect(s.state.failures).toHaveLength(1))
  expect((await listDrafts('guest'))[0].content.icon_size).toBe(98)
  await s.retryFailures()
  expect(await listDrafts('guest')).toHaveLength(0)
})
