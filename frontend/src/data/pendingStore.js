import { browserKey, runBrowserDb } from './browserDb.js'
export async function putPending(identity, description) {
  // Only serializable descriptions; never authentication or executable retry closures.
  const row = { id: browserKey(identity, `review:${description.key}`), identity, key: description.key, label: description.label, message: description.message, operationId: description.operationId || '', stagedIds: description.stagedIds || [], updatedAt: Date.now() }
  await runBrowserDb('pending', 'readwrite', (s) => s.put(row))
}
export const removePending = (identity, key) => runBrowserDb('pending', 'readwrite', (s) => s.delete(browserKey(identity, `review:${key}`)))
export async function listPending(identity) {
  return (await runBrowserDb('pending', 'readonly', (s) => s.getAll())).filter((r) => r.id === browserKey(identity, `review:${r.key}`))
}
