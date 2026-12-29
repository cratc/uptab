export function validIntent(data, id, now = Date.now()) {
  if (!/^[a-f0-9]{32}$/.test(id || '') || data?.id !== id || typeof data.title !== 'string' || !data.title.trim() || data.title.length > 160 || typeof data.url !== 'string' || data.url.length > 4096 || !Number.isFinite(data.expires) || data.expires <= now || data.expires > now + 600000) return false
  try { const url = new URL(data.url); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password } catch { return false }
}
export function collectRequest(intent, target) {
  const row = { title: intent.title.trim(), url: intent.url, icon: '', description: '', category_index: -1 }
  const desktop = target.kind === 'desktop'
  return { operation_id: intent.id, mode: 'merge', duplicate_policy: 'skip', target: { page_id: desktop ? Number(target.id) : Number(target.pageId), category_id: desktop ? 0 : Number(target.id) }, data: { format: 'uptab-nav', schema: 1, pages: [{ title: '收藏', icon: 'folder' }], items: desktop ? [{ title: row.title, url: row.url, kind: 'bookmark', zone: 'grid', page_index: 0, parent_index: -1 }] : [], notes: [], ...(desktop ? {} : { userlib: { categories: [], items: [row] } }) } }
}
