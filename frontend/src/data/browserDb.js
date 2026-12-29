/** Shared IndexedDB owner. Upgrade preserves wallpaper IDs and waits for transaction completion. */
export const DB_NAME = 'uptab-nav'
export const DB_VERSION = 3
let pending
export function browserKey(identity, entity, schema = 1) {
  return `${location.origin}${window.uptabConfig?.siteKey || ''}:${identity}:${entity}:v${schema}`
}
export function openBrowserDb() {
  if (pending) return pending
  pending = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('浏览器不支持本地恢复点存储'))
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      for (const name of ['wallpapers', 'snapshots', 'pending', 'drafts', 'timers']) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); pending = null }
      resolve(db)
    }
    request.onerror = () => reject(request.error || new Error('打不开本地仓库'))
    request.onblocked = () => reject(new Error('请关闭其他旧版导航标签页，再重试'))
  })
  pending.catch(() => { pending = null })
  return pending
}
export async function runBrowserDb(name, mode, action) {
  const db = await openBrowserDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    const req = action(tx.objectStore(name))
    let result
    req.onsuccess = () => { result = req.result }
    tx.oncomplete = () => resolve(result)
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('本地仓库操作失败，原数据未修改'))
  })
}
