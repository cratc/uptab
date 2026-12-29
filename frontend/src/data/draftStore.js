import { browserKey, runBrowserDb } from './browserDb.js'
export const draftIdentity = (user) => Number(user?.id) > 0 ? `user:${Number(user.id)}` : 'guest'
export async function putDraft(identity, entity, content, baseRevision = 0) {
  // Vue reactive arrays cannot be structured-cloned; persist only their JSON content.
  const row = { id: browserKey(identity, entity), identity, entity, content: JSON.parse(JSON.stringify(content)), baseRevision, updatedAt: Date.now() }
  await runBrowserDb('drafts', 'readwrite', (s) => s.put(row))
  return row
}
export async function listDrafts(identity) {
  const rows = await runBrowserDb('drafts', 'readonly', (s) => s.getAll())
  return rows.filter((r) => r.id === browserKey(identity, r.entity))
}
export const removeDraft = (identity, entity) => runBrowserDb('drafts', 'readwrite', (s) => s.delete(browserKey(identity, entity)))
