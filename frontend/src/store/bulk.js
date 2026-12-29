import { operationId } from '../data/operationId.js'
import { parseBookmarkHtml, htmlToData } from '../transfer/bookmarkHtml.js'
import { exportGuestData, createGuestSnapshot } from '../data/localSource.js'
import { browserKey, runBrowserDb } from '../data/browserDb.js'
import { failureDetails } from '../api.js'
export function createBulkStore({ runtime, state, say, resetNoteJobs }) {
  let scope = null
  const identity = () => `${runtime.dataEpoch}:${state.user?.id || 0}`
  const belongs = () => scope && scope.identity === identity() && scope.source === runtime.api
  function begin(data, kind, parsed = null) {
    scope = { identity: identity(), source: runtime.api, user: state.user?.id || 0 }
    state.importWizard = { data, kind, parsed, mode: 'merge', duplicate_policy: 'skip', mapping: 'folders', target_page: 0, target_category: 0, preview: null, request: null, status: 'editing', error: '' }
  }
  async function openImport(file) {
    if (!file || state.busy) return
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('文件最大 5 MiB')
      const text = await file.text()
      if (/\.html?$/i.test(file.name) || /NETSCAPE-Bookmark-file-1/i.test(text)) {
        const parsed = parseBookmarkHtml(text, { maxItems: state.limits.import || 500 })
        begin(htmlToData(parsed), 'file', parsed)
      } else begin(JSON.parse(text), 'file')
    } catch (error) { say(error.message || '无法读取文件') }
  }
  async function openGuestMigration() {
    if (!state.user) return
    try {
      const data = await exportGuestData()
      if (!data) { say('本机没有可迁移的游客数据'); return }
      begin(data, 'migration')
    } catch (error) { say(error.message) }
  }
  function closeImport() { if (state.busy) return; state.importWizard = null; scope = null }
  async function previewImport() {
    if (!belongs()) { closeImport(); say('账号已变化，请重新预览'); return }
    const wizard = state.importWizard
    wizard.status = 'previewing'; wizard.error = ''; wizard.preview = null
    try {
      if (wizard.parsed) wizard.data = htmlToData(wizard.parsed, wizard.mapping)
      const request = { operation_id: operationId(), mode: wizard.mode, duplicate_policy: wizard.duplicate_policy, target: { page_id: Number(wizard.target_page), category_id: Number(wizard.target_category) }, data: wizard.data }
      const preview = await scope.source.previewData(request)
      if (!belongs() || state.importWizard !== wizard) return
      wizard.request = { ...request, expected_revision: preview.revision }
      wizard.preview = preview
      wizard.status = 'ready'
    } catch (error) { if (state.importWizard === wizard) { wizard.error = error.message; wizard.status = 'editing' } }
  }
  function applyResult(envelope) {
    if (!belongs()) return false
    const result = envelope.result
    if (!result || !Array.isArray(result.pages) || !Array.isArray(result.items) || !Array.isArray(result.dock) || !Number.isInteger(envelope.revision)) throw new Error('响应不完整，操作结果尚未确认')
    runtime.dataEpoch++; scope.identity = identity()
    if (result.settings) Object.assign(state.settings, result.settings)
    resetNoteJobs(); state.noteDrafts = {}; state.noteSaves = {}; state.notesByItem = {}; state.lastRemoved = null; state.failures = state.failures.filter((one) => one.key === 'settings'); state.failures.forEach((one) => { one.epoch = runtime.dataEpoch })
    state.pages = result.pages; state.items = result.items; state.dock = result.dock; state.bookmarks = null; state.currentPageId = state.pages[0]?.id || 0; state.marketPageId = state.currentPageId; state.revision = envelope.revision; state.openFolderId = 0; state.selected = []; state.selecting = false
    return true
  }
  async function commitImport() {
    if (!belongs()) { closeImport(); say('账号已变化，请重新预览'); return }
    const wizard = state.importWizard
    if (!wizard.request || wizard.status !== 'ready') return
    const request = JSON.parse(JSON.stringify(wizard.request)), source = scope.source
    const pendingId = browserKey(scope.user ? `user:${scope.user}` : 'guest', request.operation_id)
    wizard.status = 'saving'; wizard.error = ''; state.busy = true
    let sent = false
    try {
      await runBrowserDb('pending', 'readwrite', (store) => store.put({ id: pendingId, operation_id: request.operation_id, request, kind: wizard.kind, snapshot_id: wizard.snapshot_id }))
      if (!belongs()) return
      if (wizard.kind === 'migration') await createGuestSnapshot()
      sent = true
      const envelope = wizard.kind === 'restore' ? await source.restoreSnapshot(wizard.snapshot_id, request) : await source[wizard.kind === 'migration' ? 'migrateData' : 'commitData'](request)
      if (!belongs()) return
      if (!applyResult(envelope)) return
      await runBrowserDb('pending', 'readwrite', (store) => store.delete(pendingId))
      wizard.status = 'done'; say('已保存，恢复点已保留。外观和图片保持原样。')
    } catch (error) {
      if (!belongs()) return
      wizard.error = error.message
      wizard.status = sent && failureDetails(error).outcome === 'unknown' ? 'unknown' : 'editing'
      if (wizard.status !== 'unknown') { wizard.preview = null; wizard.request = null; await runBrowserDb('pending', 'readwrite', (store) => store.delete(pendingId)).catch(() => {}) }
    } finally { state.busy = false }
  }
  async function reconcileImport() {
    if (!belongs() || !state.importWizard?.request) return
    const wizard = state.importWizard, request = wizard.request
    try {
      const result = await scope.source.operation(request.operation_id)
      if (!belongs()) return
      applyResult(result); wizard.status = 'done'; wizard.error = ''; say('已找到回执，保存结果已确认')
      await runBrowserDb('pending', 'readwrite', (store) => store.delete(browserKey(scope.user ? `user:${scope.user}` : 'guest', request.operation_id)))
    } catch (error) { if (belongs()) wizard.error = `${error.message}。请核对当前数据，系统不会自动重发。` }
  }
  async function recoverPending() {
    const prefix = browserKey(state.user ? `user:${state.user.id}` : 'guest', '').slice(0, -3)
    try {
      const rows = await runBrowserDb('pending', 'readonly', (store) => store.getAll())
      const row = rows.find((one) => one.id.startsWith(prefix))
      if (!row) return
      begin(row.request.data, row.kind)
      Object.assign(state.importWizard, { request: row.request, snapshot_id: row.snapshot_id, status: 'unknown', error: '发现待核对操作，请先查询回执。' })
    } catch (error) { say(error.message) }
  }
  async function loadSnapshots() {
    try { const source = runtime.api, epoch = identity(), res = await source.snapshots(); if (source !== runtime.api || epoch !== identity()) return null; state.snapshots = res.snapshots; if (state.user && state.revision !== res.revision) state.conflict = { revision: res.revision, message: '服务器版本已变化，请保留草稿后采用服务器版' }; return res }
    catch (error) { say(error.message); return null }
  }
  async function previewSnapshot(id) {
    try { const source = runtime.api, epoch = identity(), row = await source.snapshot(id); if (source === runtime.api && epoch === identity()) state.snapshotPreview = row }
    catch (error) { say(error.message) }
  }
  async function restoreSnapshot(id) {
    if (state.busy) return
    begin(null, 'restore')
    Object.assign(state.importWizard, { snapshot_id: id, restore_scope: state.snapshotPreview?.scope, request: { operation_id: operationId(), expected_revision: state.revision }, status: 'ready' })
    await commitImport()
    if (belongs() && state.importWizard?.status === 'done') { state.snapshotPreview = null; await loadSnapshots() }
  }
  return { openImport, openGuestMigration, closeImport, previewImport, commitImport, reconcileImport, recoverPending, loadSnapshots, previewSnapshot, restoreSnapshot }
}
