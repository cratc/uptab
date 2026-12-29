import { makeBackup, readBackup, sha256, toBase64, fromBase64 } from '../transfer/backupPackage.js'
import { listWallpapers, putWallpaper, removeWallpaper } from '../data/wallpaperStore.js'
import { operationId } from '../data/operationId.js'
import { listDrafts, draftIdentity } from '../data/draftStore.js'
import { putPending, removePending, listPending } from '../data/pendingStore.js'
import { failureDetails } from '../api.js'
import { remapWallpaperSettings } from '../data/wallpaperReferences.js'
export function createBackupStore({ runtime, state, boot, say }) {
  async function exportBackup() {
    try {
      const data = await runtime.api.backupData()
      if (runtime.api === runtime.localApi) {
        const mapping = new Map()
        for (const [i, row] of (await listWallpapers()).entries()) {
          const bytes = new Uint8Array(await row.blob.arrayBuffer()), key = 'local-' + i
          
          data.assets.push({ key, path: 'assets/' + key, title: row.name, width: row.width || 0, height: row.height || 0, size: bytes.length, mime: row.type || row.blob.type, sha256: await sha256(bytes), content: toBase64(bytes), source: 'local' })
          mapping.set('local:' + row.id, 'asset:' + key)
        }
        remapWallpaperSettings(data.settings, mapping)
        for (const item of data.items) { item.source = 'private'; item.site_id = 0 }
      }
      const drafts = await listDrafts(draftIdentity(state.user))
      data.unsaved_drafts = drafts.map((d) => ({ title: d.content.title || d.entity, updatedAt: d.updatedAt, entity: d.entity.startsWith('note:') ? 'note' : d.entity, content: d.entity.startsWith('note:') ? { title: d.content.title, content: d.content.content, checked: d.content.checked, category: d.content.category, due_date: d.content.due_date, archived: d.content.archived } : d.content }))
      const zip = await makeBackup(data)
      const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' })), a = document.createElement('a')
      a.href = url; a.download = 'uptab-full-backup.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
      say('完整备份已导出，草稿另列，外部资源未抓取')
    } catch (e) { say(e.message) }
  }
  async function previewBackup(file) {
    const identity = draftIdentity(state.user), epoch = runtime.dataEpoch
    try {
      const data = await readBackup(new Uint8Array(await file.arrayBuffer()))
      // A guest edit has already committed in localStorage even when the UI has not rebooted.
      const status = await runtime.api.syncStatus?.()
      if (epoch !== runtime.dataEpoch || identity !== draftIdentity(state.user)) return
      const revision = Number.isInteger(status?.revision) ? status.revision : state.revision
      state.restorePreview = { data, revision, status: 'ready', error: '', identity }
    }
    catch (e) { say(e.message) }
  }
  async function restoreBackup() {
    const preview = state.restorePreview
    if (!preview || preview.status !== 'ready' || preview.identity !== draftIdentity(state.user) || state.authRequired || state.conflict || state.busy || state.saving) return
    preview.status = 'saving'; state.busy = true
    const staged = [], source = runtime.api, epoch = runtime.dataEpoch, identity = preview.identity, id = operationId()
    let sent = false, confirmed = false
    try {
      const data = JSON.parse(JSON.stringify(preview.data))
      if (runtime.api === runtime.localApi) {
        const mapping = new Map()
        for (const a of data.assets) if (a.content) {
          const id = 'restore-' + operationId(); staged.push(id)
          await putWallpaper({ id, name: a.title, width: a.width || 0, height: a.height || 0, blob: new Blob([fromBase64(a.content)], { type: a.mime }), type: a.mime, size: a.size, createdAt: Date.now() })
          mapping.set('asset:' + a.key, 'local:' + id)
        }
        remapWallpaperSettings(data.settings, mapping)
        if (data.settings.wallpaper.startsWith('asset:')) data.settings.wallpaper = ''
      }
      const request = { operation_id: id, expected_revision: preview.revision, data }
      preview.operationId = request.operation_id
      await putPending(identity, { key: id, operationId: id, label: '完整备份恢复', message: '请核对恢复回执与当前数据', stagedIds: staged })
      if (source !== runtime.api || epoch !== runtime.dataEpoch) throw new Error('账号已变化，恢复尚未发送')
      sent = true
      const result = await source.restoreBackup(request)
      confirmed = result.status === 'confirmed'
      if (!confirmed) throw new Error('恢复结果未确认，请核对回执')
      await removePending(identity, id)
      if (source !== runtime.api || epoch !== runtime.dataEpoch) return
      state.revision = result.revision
      await boot(); state.restorePreview = null; say('完整恢复已确认')
    } catch (e) {
      const unknown = sent && !confirmed && failureDetails(e, source === runtime.localApi).outcome === 'unknown'
      if (!unknown && !confirmed) {
        for (const imageId of staged) await removeWallpaper(imageId)
        await removePending(identity, id).catch(() => {})
      }
      if (epoch !== runtime.dataEpoch) return
      state.pendingReviews = await listPending(identity).catch(() => state.pendingReviews)
      preview.error = e.message; preview.status = 'review'; say(e.message)
    } finally { if (epoch === runtime.dataEpoch) state.busy = false }
  }
  return { exportBackup, previewBackup, restoreBackup }
}
