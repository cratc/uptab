import { onScopeDispose } from 'vue'
import { draftIdentity, removeDraft, putDraft } from '../data/draftStore.js'
import { removePending } from '../data/pendingStore.js'
export function createRecoveryStore({ runtime, state, boot, setNoteDraft, openNoteWindow, loadNotes, createNote, saveNote, setSetting, say }) {
  let checking = false
  async function checkSync() {
    if (!state.booted || checking || runtime.api === runtime.localApi || document.visibilityState === 'hidden') return
    checking = true
    const epoch = runtime.dataEpoch
    try {
      const session = await runtime.remoteApi.session()
      if (epoch !== runtime.dataEpoch) return
      if (Number(session.user_id) !== Number(state.user?.id || 0)) { state.authRequired = true; return }
      if (!runtime.remoteApi.syncStatus) return
      const status = await runtime.remoteApi.syncStatus()
      if (epoch !== runtime.dataEpoch || status.revision === state.revision || state.saving || state.busy) return
      if (Object.keys(state.noteDrafts).length || state.settingsStatus !== 'success' || state.recoveredDrafts.length) {
        state.conflict = { revision: status.revision, message: '其他客户端已更新，请先保留当前内容再选择服务器版本' }
      } else await boot()
    } catch (e) { state.syncState = navigator.onLine === false ? 'offline' : 'review' }
    finally { checking = false }
  }
  const visible = () => checkSync()
  const network = () => { state.online = navigator.onLine; if (state.online) checkSync() }
  window.addEventListener('online', network); window.addEventListener('offline', network)
  document.addEventListener('visibilitychange', visible)
  const timer = setInterval(checkSync, 45000)
  onScopeDispose(() => { window.removeEventListener('online', network); window.removeEventListener('offline', network); clearInterval(timer); document.removeEventListener('visibilitychange', visible) })
  async function recoverDraft(row, choice = 'restore') {
    const identity = draftIdentity(state.user)
    if (row.identity !== identity) return
    if (choice === 'discard') {
      await removeDraft(identity, row.entity)
    } else if (row.entity.startsWith('note:')) {
      const item = state.items.find((i) => i.id === row.content.itemId)
      if (!item) { say('原笔记组件不存在，可在冲突面板另存当前内容'); return }
      await loadNotes(item.id)
      let id = row.content.noteId
      if (choice === 'copy') {
        if (state.conflict || state.authRequired) { say('先采用服务器版本后，再另存草稿'); return }
        const original = (state.notesByItem[item.id] || []).find((n) => n.id === row.content.noteId)
        const note = await createNote(item.id, original?.type || 'note')
        if (!note) return
        id = note.id
      }
      openNoteWindow(item, id)
      setNoteDraft(id, row.content)
      if (choice === 'copy') { if (!await saveNote(id, row.content)) return; await removeDraft(identity, row.entity) }
      else if (row.baseRevision !== state.revision && state.user) state.conflict = { message: '草稿基于旧版本，保存前请选择保留两份或采用服务器版' }
    } else if (row.entity === 'settings' && choice === 'restore') {
      if (state.conflict || state.authRequired || (state.user && row.baseRevision !== state.revision)) { say('设置草稿基于旧版本，请先下载核对，再采用服务器版'); return }
      for (const [key, value] of Object.entries(row.content)) if (key in state.defaults) setSetting(key, value)
    } else { downloadCurrent(row); return }
    state.recoveredDrafts = state.recoveredDrafts.filter((d) => d.id !== row.id)
  }
  async function adoptServer() {
    // Preserve unsaved work before applying a new server view.
    for (const [id, content] of Object.entries(state.noteDrafts)) {
      const note = Object.values(state.notesByItem).flat().find((n) => Number(n.id) === Number(id))
      await putDraft(draftIdentity(state.user), `note:${id}`, { ...content, noteId: Number(id), itemId: note?.item_id || 0 }, state.revision)
    }
    if (state.settingsStatus !== 'success') await putDraft(draftIdentity(state.user), 'settings', { ...state.settings }, state.revision)
    if (state.conflict) await putDraft(draftIdentity(state.user), 'desktop', { pages: state.pages, items: state.items, dock: state.dock }, state.revision)
    state.noteDrafts = {}; state.noteSaves = {}; state.notesByItem = {}; state.conflict = null; state.failures = []
    await boot()
  }
  async function clearReview(row) {
    await removePending(draftIdentity(state.user), row.key)
    state.pendingReviews = state.pendingReviews.filter((p) => p.id !== row.id)
  }
  async function reconcileReview(row) {
    if (row.identity !== draftIdentity(state.user) || !row.operationId) return
    const epoch = runtime.dataEpoch
    try {
      const receipt = await runtime.api.operation(row.operationId)
      if (epoch !== runtime.dataEpoch || receipt.status !== 'confirmed') return
      await clearReview(row)
      await adoptServer()
      say('回执已确认，已读取最新数据')
    } catch (e) { say(e.message || '尚无确认回执，请继续核对当前数据') }
  }
  function downloadCurrent(row) {
    const data = row?.entity ? { format: 'uptab-draft', schema: 1, entity: row.entity, baseRevision: row.baseRevision, content: row.content } : { format: 'uptab-draft', schema: 1, settings: { ...state.settings }, pages: state.pages, items: state.items, dock: state.dock, notes: state.noteDrafts }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'uptab-current-draft.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return { checkSync, recoverDraft, adoptServer, clearReview, reconcileReview, downloadCurrent }
}
