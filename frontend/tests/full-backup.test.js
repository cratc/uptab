import { webcrypto } from 'node:crypto'
import { it, expect, vi } from 'vitest'
import { guestBoard } from './helpers.js'
it('full backup preview uses the committed guest revision after editing without a refresh', async () => {
  const s = await guestBoard()
  const { makeBackup } = await import('../src/transfer/backupPackage.js')
  const data = await s.localApi.backupData(), zip = await makeBackup(data)
  await s.localApi.saveSettings({ icon_size: 91 })
  const committed = (await s.localApi.syncStatus()).revision
  await s.previewBackup({ arrayBuffer: async () => zip.buffer })
  expect(s.state.restorePreview.revision).toBe(committed)
  await s.restoreBackup()
  expect(s.state.restorePreview).toBeNull()
  expect((await s.localApi.bootstrap()).settings.icon_size).toBe(data.settings.icon_size)
})
it('ZIP preserves image bytes and rejects changed image digests and unsafe paths', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const { makeBackup, readBackup, sha256 } = await import('../src/transfer/backupPackage.js')
  const bytes = new Uint8Array([1,2,3]), data = { format: 'uptab-nav', schema: 2, pages: [], items: [], notes: [], settings: { wallpaper: 'asset:one' }, assets: [{ key: 'one', path: 'assets/one', size: 3, mime: 'image/png', sha256: await sha256(bytes) }] }
  const zip = await makeBackup(data, new Map([['one',bytes]]))
  expect((await readBackup(zip)).assets[0].content).toBe('AQID')
  const bad = structuredClone(data); bad.assets[0].path = '../one'
  await expect(makeBackup(bad)).rejects.toThrow('资源路径')
  data.assets[0].sha256 = 'wrong'
  await expect(makeBackup(data, new Map([['one',bytes]]))).rejects.toThrow('摘要')
})
it('guest full restore restores settings and private library and accepts 600 items', async () => {
  const s = await guestBoard()
  const data = await s.localApi.backupData()
  data.settings.icon_size = 95
  data.items = Array.from({ length: 600 }, (_,i) => ({ title: 'item'+i, url: 'https://example.com/'+i, kind: 'bookmark', zone: 'grid', page_index: 0, parent_index: -1 }))
  data.notes = []
  const revision = (await s.localApi.bootstrap()).revision
  await s.localApi.restoreBackup({ operation_id: 'guest-full-restore-001', expected_revision: revision, data })
  expect((await s.localApi.bootstrap()).settings.icon_size).toBe(95)
  expect((await s.localApi.exportData()).items).toHaveLength(600)
})
