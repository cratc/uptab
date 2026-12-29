/** 公共和本地壁纸；应用壁纸通过设置模块统一保存。 */
import { onScopeDispose } from 'vue'
import { listWallpapers } from '../data/wallpaperStore.js'
import { putWallpaper } from '../data/wallpaperStore.js'
import { removeWallpaper } from '../data/wallpaperStore.js'
import { clearWallpapers } from '../data/wallpaperStore.js'
import { computed } from 'vue'
import { localSnapshotReferences } from '../data/wallpaperReferences.js'
import { failureDetails } from '../api.js'
import { draftIdentity } from '../data/draftStore.js'
import { putPending, listPending } from '../data/pendingStore.js'

export function createWallpapersStore({ runtime, state, say, setSetting }) {
  onScopeDispose(() => {
    for (const id of customWallpaperUrls.keys()) releaseUrl(id)
  }, true)
  // 本地壁纸：单张上限 10MB、最多 60 张。都是存浏览器，界面上要如实写出来。
  const CUSTOM_WALLPAPER_LIMIT = 10 * 1024 * 1024

  const CUSTOM_WALLPAPER_MAX = 60

  /* ---------- 壁纸 ---------- */

  /** 壁纸图库：管理员在后台放进去的，只读启用的那些。 */
  async function loadWallpapers(force = false) {
    if (state.wallpapers.length && !force) {
      return state.wallpapers
    }

    if (state.wallpapersLoading) {
      return state.wallpapers
    }

    state.wallpapersLoading = true

    try {
      const res = await runtime.api.wallpapers()
      state.wallpapers = Array.isArray(res.wallpapers) ? res.wallpapers : []
    } catch (err) {
      say(err.message || '壁纸没读出来')
    } finally {
      state.wallpapersLoading = false
    }

    return state.wallpapers
  }

  /** 应用一张壁纸。存进设置，刷新后还在。 */
  function applyWallpaper(wallpaper, label) {
    const url = typeof wallpaper === 'string' ? wallpaper : (wallpaper && wallpaper.url) || ''

    if (!url) {
      say('这张壁纸没有可用地址')

      return false
    }

    setSetting('wallpaper', url)
    say(`已应用「${label || (wallpaper && wallpaper.title) || '壁纸'}」`)

    return true
  }

  /** 回到默认的渐变背景。 */
  function clearWallpaper() {
    setSetting('wallpaper', '')
    say('已恢复默认背景')
  }

  /* ---------- 自定义壁纸（存在浏览器本地） ---------- */

  /**
   * 本地壁纸在 settings.wallpaper 里记成 `local:<id>`，真正的图在 IndexedDB。
   * 内存里按 id 缓存一份 objectURL，铺背景时直接读，不用每次异步取 blob。
   */
  const customWallpaperUrls = new Map()

  function urlFor(id, blob) {
    if (customWallpaperUrls.has(id)) {
      return customWallpaperUrls.get(id)
    }

    const url = URL.createObjectURL(blob)
    customWallpaperUrls.set(id, url)

    return url
  }

  function releaseUrl(id) {
    const url = customWallpaperUrls.get(id)

    if (url) {
      URL.revokeObjectURL(url)
      customWallpaperUrls.delete(id)
    }
  }

  /** 把地址还原成能直接铺的 URL：`local:<id>` 去本地找，其它原样返回。 */
  function resolveWallpaperUrl(raw) {
    const value = String(raw || '')

    if (value.startsWith('builtin:')) return window.uptabWallpaperConfig?.builtin?.[value] || state.wallpapers.find(w => w.ref === value)?.url || ''

    if (value.startsWith('account:')) return state.accountWallpapers.find((w) => w.ref === value)?.url || ''
    if (!value.startsWith('local:')) {
      return value
    }

    const one = state.customWallpapers.find((item) => item.id === value.slice(6))

    return one ? one.url : ''
  }

  /** 读本机的自定义壁纸（进页面时调一次）。 */
  async function loadAccountWallpapers() {
    for (const row of state.accountWallpapers) if (row.url) URL.revokeObjectURL(row.url)
    state.accountWallpapers = []
    if (!state.user || !runtime.remoteApi.personalMedia) return
    const res = await runtime.remoteApi.personalMedia()
    state.mediaConfigured = res.configured; state.mediaMessage = res.message
    for (const row of res.items || []) {
      try { row.url = URL.createObjectURL(await window.uptabWallpaper.accountBlob(row.id)) } catch (e) { row.url = '' }
      state.accountWallpapers.push(row)
    }
  }
  async function uploadAccountWallpaper(file) {
    if (!state.user) { say('请先登录，或选择仅本机'); return null }
    if (file.size > CUSTOM_WALLPAPER_LIMIT) { say('图片最大 10 MiB'); return null }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      let binary = ''; for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
      const result = await runtime.remoteApi.uploadPersonalMedia({ title: file.name, content: btoa(binary) })
      await loadAccountWallpapers(); say('图片已保存到账号'); return result.item
    } catch (e) {
      if (failureDetails(e).outcome === 'unknown') {
        const identity = draftIdentity(state.user)
        await putPending(identity, { key: e.details?.operation_id || 'media-upload', operationId: e.details?.operation_id, label: '上传账号图片', message: '上传结果未知，请先核对图库与回执' }).catch((error) => { state.draftError = error.message })
        state.pendingReviews = await listPending(identity).catch(() => state.pendingReviews)
      }
      say(e.message); return null
    }
  }
  async function removeAccountWallpaper(id) {
    try { await runtime.remoteApi.removePersonalMedia(id); await loadAccountWallpapers() } catch (e) { say(e.message) }
  }
  async function loadCustomWallpapers() {
    try {
      const rows = await listWallpapers()

      state.customWallpapers = rows
        .slice()
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
        .map((row) => ({
          id: String(row.id),
          name: row.name || '未命名',
          size: Number(row.size) || 0,
          createdAt: Number(row.createdAt) || 0,
          width: Number(row.width) || 0, height: Number(row.height) || 0,
          url: urlFor(String(row.id), row.blob),
        }))
    } catch (err) {
      say(err.message || '本地壁纸没读出来')
    } finally {
      state.customWallpapersReady = true
    }

    return state.customWallpapers
  }

  /** 上传一张：先校验，再进本地库，最后加进内存列表。返回新的那条（失败给 null）。 */
  async function uploadCustomWallpaper(file) {
    if (!file) {
      return null
    }

    if (!String(file.type || '').startsWith('image/')) {
      say('只能传图片文件')

      return null
    }

    if (file.size > CUSTOM_WALLPAPER_LIMIT) {
      const mb = (CUSTOM_WALLPAPER_LIMIT / 1024 / 1024).toFixed(0)

      say(`这张 ${(file.size / 1024 / 1024).toFixed(1)}MB，超过 ${mb}MB 上限`)

      return null
    }

    if (state.customWallpapers.length >= CUSTOM_WALLPAPER_MAX) {
      say(`本地最多存 ${CUSTOM_WALLPAPER_MAX} 张，先删几张再加`)

      return null
    }

    const id = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const record = {
      id,
      name: file.name || '未命名',
      type: file.type,
      size: file.size,
      createdAt: Date.now(),
      blob: file,
    }

    try {
      const probeUrl = URL.createObjectURL(file)
      try {
        const image = new Image(); image.src = probeUrl; await image.decode()
        record.width = image.naturalWidth; record.height = image.naturalHeight
      } finally { URL.revokeObjectURL(probeUrl) }
      await putWallpaper(record)
    } catch (err) {
      say('存不进去，浏览器本地空间可能不够了')

      return null
    }

    const item = {
      id,
      name: record.name,
      size: record.size,
      createdAt: record.createdAt,
      width: record.width, height: record.height,
      url: urlFor(id, file),
    }

    state.customWallpapers.unshift(item)
    say(`已加入本地壁纸「${item.name}」`)

    return item
  }

  /** 删一张。如果正用着它，顺手退回默认背景，不然会留一个指不到图的地址。 */
  async function removeCustomWallpaper(id) {
    try {
      if ((await localSnapshotReferences()).has(`local:${id}`)) { say('历史恢复点仍引用这张图片，请保留它'); return false }
      if (state.settings.wallpaper === `local:${id}`) { say('先更换当前壁纸，再删除图片'); return false }
      await removeWallpaper(id)
    } catch (err) {
      say('删不掉，稍后再试')

      return false
    }

    state.customWallpapers = state.customWallpapers.filter((item) => item.id !== id)

    if (String(state.settings.wallpaper || '') === `local:${id}`) {
      setSetting('wallpaper', '')
      say('正在用的这张被删了，已回到默认背景')
    }

    releaseUrl(id)

    return true
  }

  /** 清空本地壁纸。 */
  async function clearCustomWallpapers() {
    try {
      if ((await localSnapshotReferences()).size || String(state.settings.wallpaper).startsWith('local:')) { say('当前壁纸或历史恢复点仍引用本机图片，请保留它们'); return false }
      await clearWallpapers()
    } catch (err) {
      say('清不掉，稍后再试')

      return false
    }

    state.customWallpapers.forEach((item) => releaseUrl(item.id))
    state.customWallpapers = []

    if (String(state.settings.wallpaper || '').startsWith('local:')) {
      setSetting('wallpaper', '')
    }

    say('本地壁纸已清空')

    return true
  }

  /** 应用一张本地壁纸。 */
  function applyCustomWallpaper(id) {
    const item = state.customWallpapers.find((one) => one.id === id)

    if (!item) {
      say('这张本地壁纸已经不在本机了')

      return false
    }

    setSetting('wallpaper', `local:${id}`)
    say(`已应用「${item.name}」`)

    return true
  }

  /** 随机挑一张可用的（公共图库 + 本地），尽量避开当前这张。 */
  function pickRandomWallpaper() {
    const currentUrl = String(state.settings.wallpaper || '')
    const pool = []

    state.wallpapers.forEach((one) => {
      if (one && one.url) {
        pool.push(one.ref || one.url)
      }
    })

    state.customWallpapers.forEach((one) => pool.push(`local:${one.id}`))
    state.accountWallpapers.forEach((one) => { if (one.url) pool.push(one.ref) })

    if (!pool.length) {
      return ''
    }

    const others = pool.filter((url) => url !== currentUrl)
    const list = others.length ? others : pool

    return list[Math.floor(Math.random() * list.length)]
  }

  /** 手动换一张（右键菜单「换一张壁纸」/ 设置页按钮）。 */
  async function shuffleWallpaper() {
    const next = pickRandomWallpaper()

    if (!next) {
      say('还没有可用的壁纸，先去壁纸库放几张')

      return false
    }

    if (window.uptabWallpaper && !await window.uptabWallpaper.apply({ ...state.settings, wallpaper: next }, resolveWallpaperUrl(next))) { say('图片无法读取，保留原背景'); return false }
    setSetting('wallpaper', next)

    return true
  }

  const hasWallpaper = computed(() => !!resolveWallpaperUrl(state.settings.wallpaper))

  /**
   * 下载当前正在显示的背景图。
   *
   * 默认渐变没有文件可下，如实说一句，不假装下了一个东西。
   */
  async function downloadWallpaper(selected, title) {
    const raw = typeof selected === 'string' ? selected : String(state.settings.wallpaper || '')
    const url = resolveWallpaperUrl(raw)

    if (!url) {
      say('当前是默认背景，没有可下载的壁纸')

      return false
    }

    // 本地那张：raw 是 local:<id>，文件名取上传时的原名
    const localItem = raw.startsWith('local:')
      ? state.customWallpapers.find((one) => `local:${one.id}` === raw)
      : null

    try {
      const res = await fetch(url, localItem ? undefined : { credentials: 'omit' })

      if (!res.ok) {
        throw new Error('取图失败')
      }

      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = href
      link.download = title || (localItem ? localItem.name : wallpaperName(url))
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(href)
      say('已开始下载')

      return true
    } catch (err) {
      say('下载失败：这张图可能不允许跨站取。可以在新窗口打开后另存为。')

      return false
    }
  }

  function wallpaperName(url) {
    const clean = String(url).split('?')[0].split('#')[0]
    const tail = clean.substring(clean.lastIndexOf('/') + 1)
    const dot = tail.lastIndexOf('.')

    if (!tail || dot <= 0) {
      return `uptab-wallpaper-${Date.now()}.jpg`
    }

    return tail
  }

  return {
    loadAccountWallpapers, uploadAccountWallpaper, removeAccountWallpaper,
    CUSTOM_WALLPAPER_LIMIT, CUSTOM_WALLPAPER_MAX, loadWallpapers, applyWallpaper, clearWallpaper,
    resolveWallpaperUrl, loadCustomWallpapers, uploadCustomWallpaper, removeCustomWallpaper,
    clearCustomWallpapers, applyCustomWallpaper, pickRandomWallpaper, shuffleWallpaper, hasWallpaper,
    downloadWallpaper,

  }
}
