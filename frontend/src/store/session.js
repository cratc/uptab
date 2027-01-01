/** 会话探测与初始化；统一选择数据源，并在身份变化时重置待保存任务。 */
import { setSession, setVersionContext } from '../api.js'
import { draftIdentity, listDrafts } from '../data/draftStore.js'
import { listPending } from '../data/pendingStore.js'

export function createSessionStore({ runtime, state, resetSettingsSession, resetNoteJobs, bootPageId, loadCustomWallpapers, loadAccountWallpapers }) {
  /* ---------- 读 ---------- */

  /**
   * 实时确认登录态，顺便换一枚新 nonce。
   *
   * 为什么非要这一问：页面 HTML 里那份 uptabConfig 是渲染时写死的，只要中间
   * 任何一层缓存住了页面（宝塔的 fastcgi_cache、CDN、整站缓存插件），登录用户
   * 就可能收到一份游客版 HTML，于是被判定成游客、进默认界面。这个问题在浏览器
   * 端无解（缓存不在浏览器），只能由服务器当场回答。
   *
   * 失败就静默退回 HTML 的判断：老版本 HTML 里还没有这个路由，断网也走这条路，
   * 不能因为探测失败就把页面卡住。
   */
  async function probeSession() {
    try {
      const s = await runtime.remoteApi.session()

      if (!s || typeof s.user_id === 'undefined') {
        return
      }

      const nextApi = Number(s.user_id) > 0 ? runtime.remoteApi : runtime.localApi
      if (runtime.api !== nextApi || (state.user && Number(state.user.id) !== Number(s.user_id))) {
        resetSettingsSession()
        runtime.dataEpoch++
        runtime.sessionEpoch++
        state.saving = false
        state.notesByItem = {}
        state.noteDrafts = {}
        state.recoveredDrafts = []; state.pendingReviews = []; state.conflict = null; state.draftError = ''
        state.noteSaves = {}
        resetNoteJobs()
        state.lastRemoved = null
        state.failures = []
        state.bookmarks = null
        state.importWizard = null
        state.snapshots = []
        state.snapshotPreview = null
        state.librarySource = null
        state.settings = {}
        state.saveError = ''
        state.openFolderId = 0
        state.noteWindow = { itemId: 0, activeId: 0, mode: 'edit' }
        state.selected = []
        state.selecting = false
      }
      runtime.api = nextApi
      state.authRequired = false
      setSession(s)
    } catch (err) {
      /* 探测不了就按 HTML 的标记继续，不打断使用 */
    }
  }

  async function boot() {
    state.booting = true
    // 先问「我是谁」，再决定数据从哪来。必须在 api.bootstrap() 之前。
    await probeSession()

    try {
      const data = await runtime.api.bootstrap()
      state.user = data.user || null
      state.revision = Number(data.revision) || 0
      state.version = data.version || ''
      state.lastConfirmed = Date.now()
      if (runtime.api === runtime.remoteApi) setVersionContext({ revision: () => state.revision, blocked: () => state.authRequired || !!state.conflict, confirm: (revision) => { state.revision = revision; state.lastConfirmed = Date.now() }, fail: (error) => { if (error.status === 409) state.conflict = { revision: error.details?.revision, message: error.message }; if (error.category === 'auth') state.authRequired = true } })
      else setVersionContext(null)
      state.pages = Array.isArray(data.pages) ? data.pages : []
      state.items = Array.isArray(data.items) ? data.items : []
      state.dock = Array.isArray(data.dock) ? data.dock : []
      state.limits = data.limits || {}
      state.libraryAvailable = !(data.library && data.library.available === false)
      state.defaults = data.defaults || {}
      Object.assign(state.settings, data.settings || {})
      // 「刷新记住页面滚动」开着时，回到上次看的那一页
      state.currentPageId = bootPageId()
      state.marketPageId = state.currentPageId

      // 本地壁纸存在这个浏览器里，读完才知道 settings.wallpaper 里的 local:<id> 指向哪张图
      await loadCustomWallpapers()
      try { await loadAccountWallpapers() } catch (e) { state.mediaMessage = e.message }
      try { state.recoveredDrafts = await listDrafts(draftIdentity(state.user)); state.pendingReviews = await listPending(draftIdentity(state.user)) } catch (e) { state.draftError = '无法读取本机草稿：' + e.message }
    } catch (err) {
      state.error = err.message || '接口没有返回'
    } finally {
      state.booted = true
      state.booting = false
    }

    applyUrlIntent()
  }

  /**
   * URL 意图：`?uptab=dock` 进页面就开设置面板、停在「底栏设置」。
   *
   * 全站底栏右上角那颗齿轮就是往这跳的 —— 用户在别的页面看到底栏，
   * 点一下过来就能关，不用自己在右键菜单里翻。
   * 打开后把参数从地址栏抹掉，否则刷新一次弹一次。
   */
  function applyUrlIntent() {
    let params = null

    try {
      params = new URLSearchParams(window.location.search)
    } catch (err) {
      return
    }

    if (params.get('uptab') !== 'dock') {
      return
    }

    state.settingsSection = 'dock'
    state.settingsOpen = true

    try {
      params.delete('uptab')
      const search = params.toString()
      const next = window.location.pathname + (search ? '?' + search : '') + window.location.hash

      window.history.replaceState(null, '', next)
    } catch (err) {
      // 换不掉就算了，参数留着不影响功能
    }
  }

  return { boot }
}
