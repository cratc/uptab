export const TTL = 10 * 60 * 1000
export const validId = id => /^[a-f0-9]{32}$/.test(id || '')
export function navigationUrl(value, local = false) {
  const url = new URL(value)
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.hostname.endsWith('.test') || url.hostname.endsWith('.localhost')
  if (url.protocol !== 'https:' && !(local && localHost && url.protocol === 'http:')) throw new Error('请使用 HTTPS；本地调试可允许 localhost 或 .test 的 HTTP')
  if (url.username || url.password || url.hash || url.searchParams.has('uptab_collect')) throw new Error('导航地址不能包含认证、片段或收藏请求参数')
  return url.href
}
export function samePage(actual, expected) {
  try { const a = new URL(actual); a.searchParams.delete('uptab_collect'); return a.href === expected } catch { return false }
}
export function canClaim(intent, sender, now = Date.now()) {
  return !!intent && intent.expires > now && sender.frameId === 0 && sender.tab?.id === intent.tabId && sender.origin === intent.origin && samePage(sender.url || '', intent.navigation) && intent.status !== 'done'
}
