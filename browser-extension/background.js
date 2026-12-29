import { TTL, validId, navigationUrl, samePage, canClaim } from './shared.js'
// Session data is available only to trusted extension contexts, never to content scripts.
chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
const key = id => 'intent:' + id
async function config() { const c = await chrome.storage.local.get(['navigation', 'local']); if (!c.navigation) throw new Error('先设置自己的 uptab 导航地址'); return { ...c, navigation: navigationUrl(c.navigation, c.local) } }
async function inject(tab) {
  const rows = await chrome.storage.session.get(null)
  const intent = Object.values(rows).find(i => i.tabId === tab.id && i.expires > Date.now() && samePage(tab.url, i.navigation) && i.status !== 'done')
  if (!intent) return
  await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, files: ['collect-bridge.js'] })
}
chrome.tabs.onUpdated.addListener((tabId, change, tab) => { if (change.status === 'complete') inject(tab).catch(() => {}) })
chrome.tabs.onRemoved.addListener(async tabId => { const rows = await chrome.storage.session.get(null); await chrome.storage.session.remove(Object.keys(rows).filter(k => rows[k].tabId === tabId)) })
async function handle(message, sender) {
  if (sender.id !== chrome.runtime.id) throw new Error('来源无效')
  if (!sender.url?.startsWith(chrome.runtime.getURL(''))) {
    if (!sender.tab) throw new Error('来源无效')
    if (!validId(message.id)) throw new Error('请求无效')
    const intent = (await chrome.storage.session.get(key(message.id)))[key(message.id)]
    if (!canClaim(intent, sender)) throw new Error('收藏请求已过期或不属于此页面')
    if (message.type === 'claim') return { id: message.id, title: intent.title, url: intent.url, expires: intent.expires }
    if (message.type === 'result' && ['confirmed', 'unknown', 'cancelled'].includes(message.status)) {
      intent.status = message.status === 'unknown' ? 'unknown' : 'done'
      await chrome.storage.session.set({ [key(message.id)]: intent }); return { ok: true }
    }
    throw new Error('消息无效')
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL(''))) throw new Error('仅扩展页面可以操作')
  if (message.type === 'config') return config()
  if (message.type !== 'collect') throw new Error('消息无效')
  const c = await config()
  if (!await chrome.permissions.contains({ origins: [new URL(c.navigation).origin + '/*'] })) throw new Error('请先在设置中授予导航站点权限')
  if (!Number.isInteger(message.tabId)) throw new Error('没有可收藏的当前标签页')
  const active = await chrome.tabs.get(message.tabId)
  if (!active.active) throw new Error('原标签页已变化，请重新点击工具栏')
  if (!active?.url || !/^https?:$/.test(new URL(active.url).protocol)) throw new Error('这个标签页不能收藏，请打开普通网页')
  if (active.url.length > 4096 || new URL(active.url).username || new URL(active.url).password) throw new Error('请使用不含认证信息、长度不超过 4096 字符的网页地址')
  const rows = await chrome.storage.session.get(null)
  await chrome.storage.session.remove(Object.keys(rows).filter(k => rows[k].expires <= Date.now()))
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
  const target = new URL(c.navigation); target.searchParams.set('uptab_collect', id)
  // Bind the intent before allowing the destination page to load.
  const tab = await chrome.tabs.create({ url: 'about:blank' })
  await chrome.storage.session.set({ [key(id)]: { tabId: tab.id, navigation: c.navigation, origin: target.origin, expires: Date.now() + TTL, title: String(active.title || active.url).slice(0, 160), url: active.url.slice(0, 4096), status: 'pending' } })
  await chrome.tabs.update(tab.id, { url: target.href })
  return { ok: true }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => { handle(message || {}, sender).then(reply, e => reply({ error: e.message })); return true })
