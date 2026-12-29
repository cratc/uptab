/**
 * 自定义壁纸的本地仓库（IndexedDB）。
 *
 * 为什么不用 localStorage：壁纸是几 MB 的大图，localStorage 一共才 5MB 上下，
 * 塞一张就满。IndexedDB 直接存 Blob，没这个问题，而且是异步的，不卡界面。
 *
 * 这一层只管存/取/删，不碰任何 UI 状态 —— 内存里的 objectURL 由 store.js 管。
 * 数据只在本机浏览器里，换设备或清缓存就没了，这一点在界面上要如实说。
 */

import { runBrowserDb } from './browserDb.js'
const run = (mode, action) => runBrowserDb('wallpapers', mode, action)

/** 全部本地壁纸，含 blob。 */
export function listWallpapers() {
  return run('readonly', (store) => store.getAll()).then((rows) => (Array.isArray(rows) ? rows : []))
}

export function putWallpaper(record) {
  return run('readwrite', (store) => store.put(record))
}

export function removeWallpaper(id) {
  return run('readwrite', (store) => store.delete(id))
}

export function clearWallpapers() {
  return run('readwrite', (store) => store.clear())
}
