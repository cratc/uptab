import { operationId } from './operationId.js'
import { browserKey, runBrowserDb } from './browserDb.js'
import { buildImportPlan } from '../transfer/importPlan.js'
import { ApiError } from '../api.js'
const copy = (value) => JSON.parse(JSON.stringify(value))
export const localFingerprint = (db) => JSON.stringify([db.pages, db.items, db.notes, db.settings, db.userlib, db.categories])
const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value
export function createLocalBulk(getDb, setDb, limits, validate) {
  const snapshotPrefix = browserKey('guest', 'snapshot:')
  const fail = (message, code, status = 400) => { throw new ApiError(message, status, code, { outcome: 'failed' }) }
  async function createSnapshot(scope = 'desktop,userlib') {
    if (!['desktop', 'userlib', 'desktop,userlib', 'full'].includes(scope)) fail('恢复范围无效', 'uptab_snapshot_scope')
    const previous = await runBrowserDb('snapshots', 'readonly', (store) => store.getAll())
    const order = Math.max(Date.now(), ...previous.filter((one) => one.id.startsWith(snapshotPrefix)).map((one) => one.order || 0)) + 1
    const db = getDb(), record = { id: snapshotPrefix + operationId(), scope, order, revision: db.revision, created_at: new Date().toISOString(), data: {} }
    if (scope === 'full') record.data.full = copy(db)
    if (scope.includes('desktop')) record.data.desktop = copy({ pages: db.pages, items: db.items, notes: db.notes })
    if (scope.includes('userlib')) record.data.userlib = copy({ userlib: db.userlib, categories: db.categories })
    await runBrowserDb('snapshots', 'readwrite', (store) => store.put(record)); const rows = await snapshots()
    for (const old of rows.snapshots.slice(5)) await runBrowserDb('snapshots', 'readwrite', (store) => store.delete(old.id))
    return { id: record.id, scope }
  }
  async function snapshots() {
    const rows = await runBrowserDb('snapshots', 'readonly', (store) => store.getAll())
    return { snapshots: rows.filter((one) => one.id.startsWith(snapshotPrefix)).sort((a, b) => b.order - a.order).map(({ data, ...meta }) => meta), revision: getDb().revision }
  }
  async function snapshot(id) {
    if (!String(id).startsWith(snapshotPrefix)) fail('恢复点不在当前身份中', 'uptab_snapshot_missing', 404)
    const record = await runBrowserDb('snapshots', 'readonly', (store) => store.get(id))
    if (!record) fail('恢复点不在了', 'uptab_snapshot_missing', 404)
    return record
  }
  async function execute(request, mutate) {
    if (!/^[a-zA-Z0-9_-]{12,80}$/.test(request.operation_id || '') || !Number.isInteger(request.expected_revision) || request.expected_revision < 0) fail('缺少有效操作编号或预览版本', 'uptab_operation_invalid')
    const db = getDb(), digest = JSON.stringify(canonical(request)), receipt = db.operations[request.operation_id]
    if (receipt) { if (receipt.digest !== digest) fail('同一操作编号的内容发生变化', 'uptab_operation_conflict', 409); return copy(receipt.result) }
    if (request.expected_revision !== db.revision) fail('预览后数据已变化，请重新预览', 'uptab_revision_conflict', 409)
    const before = localFingerprint(db), result = await mutate()
    const next = getDb(), revision = db.revision + (before !== localFingerprint(next) ? 1 : 0)
    const envelope = { operation_id: request.operation_id, revision, status: 'confirmed', result }
    next.operations[request.operation_id] = { digest, result: envelope }
    return copy(envelope)
  }
  async function commitData(request) {
    return execute(request, async () => {
      const plan = buildImportPlan(getDb(), request, limits(), validate)
      await createSnapshot(plan.scope)
      setDb(plan.db)
      return { counts: plan.counts, mapping: plan.mapping, pages: plan.db.pages, items: plan.db.items.filter((one) => one.zone !== 'dock'), dock: plan.db.items.filter((one) => one.zone === 'dock') }
    })
  }
  async function restoreSnapshot(id, request) {
    return execute({ ...request, snapshot_id: id }, async () => {
      const record = await snapshot(id)
      const next = copy(getDb())
      if (record.data.full) Object.assign(next, record.data.full, { operations: next.operations, seq: next.seq, revision: next.revision })
      if (record.data.desktop) Object.assign(next, record.data.desktop)
      if (record.data.userlib) Object.assign(next, record.data.userlib)
      const totals = { pages: next.pages.length, items: next.items.length, notes: next.notes.length, userlib: next.userlib.length, categories: next.categories.length, folders: next.items.filter((one) => one.kind === 'folder').length, widgets: next.items.filter((one) => one.kind === 'widget').length, dock: next.items.filter((one) => one.zone === 'dock').length }
      for (const [key, count] of Object.entries(totals)) if (count > (limits()[key] || (key === 'categories' ? 500 : Infinity))) fail(`恢复后 ${key} 数量超过当前上限`, `uptab_${key}_full`)
      await createSnapshot(record.scope)
      // Keep allocators monotonic when restoring old IDs.
      for (const [kind, collection] of [['page', next.pages], ['item', next.items], ['note', next.notes], ['userlib', next.userlib], ['category', next.categories]]) next.seq[kind] = Math.min(next.seq[kind] || 0, ...collection.map((one) => one.id))
      setDb(next)
      return { pages: next.pages, items: next.items.filter((one) => one.zone !== 'dock'), dock: next.items.filter((one) => one.zone === 'dock'), settings: record.scope === 'full' ? next.settings : undefined, counts: { restored: true } }
    })
  }
  return { createSnapshot, snapshots, snapshot, restoreSnapshot, commitData,
    execute,
    migrateData: commitData,
    async previewData(request) { const plan = buildImportPlan(getDb(), request, limits(), validate); return { revision: getDb().revision, counts: plan.counts, scope: plan.scope } },
    async operation(id) { const record = getDb().operations[id]; if (!record) fail('没有已确认回执，请核对数据后再决定', 'uptab_operation_missing', 404); return copy(record.result) },
  }
}
