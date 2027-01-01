/**
 * 接口层。
 *
 * 地址由 PHP 注入（uptabConfig.routes），不在前端拼 rest_url。
 * 站点改固定链接、走 ?rest_route= 都不用动这里。
 *
 * 但有一种站必须在这里兜一下：nginx 没配 try_files 的站（尤其是页面做成 xxx.html
 * 的静态化站），/wp-json/ 这种路径没人接，直接落 nginx 的 404。这时同一个接口
 * 换 index.php?rest_route= 就通 —— WordPress 两种形式都认。
 * 所以只有路由未匹配的 404 才换地址重试一次，业务数据不存在不会触发降级。
 * 成功就把「这个站要走退路」记进 sessionStorage，
 * 之后每次直接用退路，不再先撞一遍 404。
 */

import { reactive } from 'vue'
import { operationId } from './data/operationId.js'

const cfg = reactive(window.uptabConfig || {})
const routes = cfg.routes || {}

const MODE_KEY = 'uptab.restMode'

function storageGet(key) {
  try {
    return window.sessionStorage.getItem(key)
  } catch (error) {
    return null
  }
}

function storageSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value)
  } catch (error) {
    /* 隐私模式写不了，忽略：最多每次多撞一次 404 */
  }
}

/**
 * /wp-json/uptab/v1/xxx?y=1  →  /index.php?rest_route=/uptab/v1/xxx&y=1
 *
 * 子目录安装（/blog/wp-json/...）也跟着前缀走。不是美化地址就返回空串。
 */
function queryForm(url) {
  try {
    const u = new URL(url, window.location.href)
    const marker = '/wp-json/'
    const at = u.pathname.indexOf(marker)

    if (at < 0) {
      return ''
    }

    const base = u.pathname.slice(0, at)
    const route = u.pathname.slice(at + marker.length)

    if (!route) {
      return ''
    }

    const tail = u.search ? `&${u.search.slice(1)}` : ''

    return `${u.origin}${base}/index.php?rest_route=/${route}${tail}`
  } catch (error) {
    return ''
  }
}

export class ApiError extends Error {
  constructor(message, status = 0, code = '', details = {}) {
    super(message)
    this.name = 'ApiError'
    this.details = details
    this.status = status
    this.code = code
    this.category = status === 401 || code === 'rest_cookie_invalid_nonce' || code === 'uptab_need_login' ? 'auth' :
      ['uptab_transactions_required', 'uptab_no_route', 'uptab_rest_blocked'].includes(code) ? 'configuration' :
      code === 'uptab_local_storage_failed' ? 'storage' : status === 403 ? 'permission' :
      status === 429 ? 'transient' : status >= 400 && status < 500 ? 'input' : 'transient'
    this.outcome = details.outcome || (status >= 400 && status < 500 ? 'failed' : 'unknown')
    this.retryable = ['transient', 'storage'].includes(this.category)
  }
}

export function failureDetails(error, local = false) {
  if (error instanceof ApiError) return { category: error.category, outcome: error.outcome, retryable: error.retryable }
  return { category: 'transient', outcome: local ? 'failed' : 'unknown', retryable: true }
}

function send(url, options) {
  const { auth = true, headers: suppliedHeaders, ...fetchOptions } = options
  const headers = new Headers(suppliedHeaders)
  if (auth && cfg.nonce) {
    headers.set('X-WP-Nonce', cfg.nonce)
  } else {
    headers.delete('X-WP-Nonce')
  }

  return fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    ...fetchOptions,
    headers,
  })
}

let versionContext = null
let writeQueue = Promise.resolve()
export function setVersionContext(context) { versionContext = context }
function request(url, options = {}) {
  const batch = typeof options.body === 'string' && JSON.parse(options.body).expected_revision !== undefined
  if (!versionContext || !options.method || options.method === 'GET' || options.body instanceof FormData) return performRequest(url, options)
  const context = versionContext
  const task = writeQueue.catch(() => {}).then(async () => {
    if (context !== versionContext || context.blocked()) throw new ApiError('账号已变化或保存需核对', 409, 'uptab_revision_conflict')
    const headers = new Headers(options.headers)
    if (!batch) {
      headers.set('X-Uptab-Revision', String(context.revision()))
      headers.set('X-Uptab-Operation', operationId())
    }
    try {
      const result = await performRequest(url, { ...options, headers })
      if (context === versionContext && Number.isInteger(result.revision)) context.confirm(result.revision)
      return result
    } catch (error) { if (context === versionContext) context.fail(error); error.details = { ...error.details, operation_id: batch ? JSON.parse(options.body).operation_id : headers.get('X-Uptab-Operation') }; throw error }
  })
  writeQueue = task
  return task
}
async function performRequest(url, options = {}) {
  if (!url) {
    throw new ApiError('这个接口还没挂上', 0, 'uptab_no_route')
  }

  const preferQuery = storageGet(MODE_KEY) === 'query'
  const target = (preferQuery && queryForm(url)) || url

  let res
  let body
  const read = async (address) => {
    try {
      res = await send(address, options)
      try { body = await res.json() } catch (error) { if (options.signal?.aborted) throw error; body = null }
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ApiError('连接中断，操作结果尚未确认，请检查网络', 0, 'uptab_network_failed', {
        outcome: options.method && options.method !== 'GET' ? 'unknown' : 'failed',
      })
    }
  }
  await read(target)

  // 还是美化地址却拿到 404：这个站的 nginx 没把 /wp-json/ 交给 WordPress，换形式再试一次。
  if (res.status === 404 && (!body || body.code === 'rest_no_route') && target === url) {
    const alt = queryForm(url)

    if (alt && alt !== url) {
      await read(alt)

      if (res.ok) {
        storageSet(MODE_KEY, 'query')
      }
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new ApiError('登录已过期，刷新页面重新登录', 401, 'uptab_need_login')
    }

    // 404 且拿不到 JSON，说明是服务器自己的 404 页 —— 接口根本没到 WordPress。
    if (res.status === 404 && !body) {
      throw new ApiError(
        '接口被服务器挡住了（/wp-json 没交给 WordPress）。给伪静态加上 try_files，或放行 /wp-json',
        404,
        'uptab_rest_blocked',
      )
    }

    throw new ApiError((body && body.message) || `请求失败（${res.status}）`, res.status, body && body.code, body?.data || {})
  }

  if (!body || typeof body !== 'object') throw new ApiError('响应不完整，操作结果尚未确认', res.status, 'uptab_invalid_response')

  return body
}

export const config = cfg

const uncertainWrites = new Map()
const pendingWrites = new Map()

function routeUrl(url, path = '', params = {}) {
  if (!url) return ''
  const target = new URL(url, window.location.href)
  if (path) {
    if (target.searchParams.has('rest_route')) {
      target.searchParams.set('rest_route', target.searchParams.get('rest_route').replace(/\/$/, '') + path)
    } else {
      target.pathname = target.pathname.replace(/\/$/, '') + path
    }
  }

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return
    }
    target.searchParams.set(key, String(value))
  })

  return target.href
}

function siblingRoute(url, path) {
  const u = new URL(url, location.href)
  if (u.searchParams.has('rest_route')) u.searchParams.set('rest_route', u.searchParams.get('rest_route').replace(/[^/]+$/, path))
  else u.pathname = u.pathname.replace(/[^/]+$/, path)
  return u.href
}
function post(url, data) {
  return request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data || {}),
  })
}

// 只读仓库请求可被切换操作取消，并设置上限，避免网络挂起后一直显示加载中。
async function libraryRead(url, { signal, force = false } = {}) {
  const controller = new AbortController()
  let timedOut = false
  const cancel = () => controller.abort()
  if (signal?.aborted) cancel()
  else signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, 12000)
  try {
    return await request(url, { auth: false, signal: controller.signal, cache: force ? 'no-store' : 'no-cache' })
  } catch (error) {
    if (timedOut && !signal?.aborted) throw new ApiError('网址库读取超时，请重试', 0, 'uptab_library_timeout', { outcome: 'failed' })
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

export const api = {
  /**
   * 会话探测：此刻到底是不是登录用户。
   *
   * 随机段放在**路径**里而不是 query string 上：不少缓存层（含部分 CDN 的
   * 「忽略查询参数」开关）会把 ?xxx 剥掉，那所有探测就命中同一个缓存对象，
   * 拿回来的永远是第一次的答案。路径不同则缓存键一定不同。
   */
  session: () => {
    if (!routes.session) {
      throw new ApiError('这个接口还没挂上', 0, 'uptab_no_route')
    }

    return request(routeUrl(routes.session, `/${Date.now()}`), { auth: false, cache: 'no-store' })
  },

  bootstrap: async () => {
    const result = await request(routes.bootstrap)
    if (!Array.isArray(result.pages) || !Array.isArray(result.items) || !Array.isArray(result.dock)) {
      throw new ApiError('没能读取完整数据', 0, 'uptab_invalid_response', { outcome: 'failed' })
    }
    uncertainWrites.clear()
    return result
  },
  suggestions: (q) => request(routeUrl(siblingRoute(routes.bootstrap, 'search/suggestions'), '', { q }), { auth: false }),
  backupData: () => request(siblingRoute(routes.bootstrap, 'data/backup')),
  restoreBackup: (data) => post(siblingRoute(routes.bootstrap, 'data/restore'), data),
  personalMedia: () => request(siblingRoute(routes.bootstrap, 'media')),
  uploadPersonalMedia: (data) => post(siblingRoute(routes.bootstrap, 'media'), data),
  removePersonalMedia: (id) => request(routeUrl(siblingRoute(routes.bootstrap, 'media'), `/${id}`), { method: 'DELETE' }),
  syncStatus: () => request(siblingRoute(routes.bootstrap, 'sync/status'), { cache: 'no-store' }),
  pages: () => request(routes.pages),
  saveSettings: (data) => post(routes.settings, data),

  /* 网站仓库 */
  libraryCategories: (options) => libraryRead(routes.libraryCategories, options),
  librarySites: (params, options) => libraryRead(routeUrl(routes.librarySites, '', params), options),
  librarySite: (id, options) => libraryRead(routeUrl(routes.librarySites, `/${Number(id)}`), { ...options, force: true }),

  /* 自定义网站的「获取信息」。得服务器去抓一次目标网址，游客态没有这个能力。 */
  libraryFetch: (url) =>
    cfg.guest
      ? Promise.reject(new ApiError('游客模式不能自动抓取网站信息，手动填一下吧', 0, 'uptab_guest_denied'))
      : post(routes.libraryFetch, { url }),

  /* 本地图标上传：走 WordPress 自带的媒体接口，不另开一个上传端点。
   * 游客态没有媒体库，在这里就说清楚 —— 别让它打到 401 再冒一句看不懂的话。 */
  uploadMedia: (file) => {
    if (cfg.guest) {
      return Promise.reject(new ApiError('游客模式不能上传图片，填图片地址吧', 0, 'uptab_guest_denied'))
    }

    const form = new FormData()
    form.append('file', file)

    return request(routes.media, { method: 'POST', body: form })
  },

  /* 自己的磁贴 */
  createItem: (data) => post(routes.items, data),
  itemSnapshot: (id) => request(routeUrl(routes.items, `/${id}`), { cache: 'no-store' }),
  deleteItem: (id) => request(routeUrl(routes.items, `/${id}`), { method: 'DELETE' }),
  updateItem: (id, data) => post(routeUrl(routes.items, `/${id}`), data),

  /* 撤销：把删之前存下的整行恢复回来 */
  restoreItems: (data) => post(routes.itemsRestore, data),

  /* 页签 */
  createPage: (data) => post(routes.pages, data),
  updatePage: (id, data) => post(routeUrl(routes.pages, `/${id}`), data),
  deletePage: (id) => request(routeUrl(routes.pages, `/${id}`), { method: 'DELETE' }),
  movePage: (id, dir) => post(routeUrl(routes.pages, `/${id}/move`), { dir }),

  /* 拖拽落点：换页 / 换区域 / 进文件夹 / 排位置 */
  moveItem: (id, data) => post(routeUrl(routes.items, `/${id}/move`), data),

  /* 自由布局：把一枚磁贴放到指定格（压到的往后挤） */
  placeItem: (id, data) => post(routeUrl(routes.items, `/${id}/place`), data),

  /* 自由布局：给一页铺一遍位（第一次切到自由模式时用） */
  layoutItems: (data) => post(routeUrl(routes.items, '/layout'), data),

  /* 文件夹 */
  createFolder: (data) => post(routes.folders, data),
  dissolveFolder: (id) => post(routeUrl(routes.folders, `/${id}/dissolve`), {}),

  /* 组件：运行数据（热榜会往外拿）与已添加人数 */
  widgetStats: () => request(routes.widgetStats, { auth: false }),
  widgetData: (type, params) => request(routeUrl(routes.widgets, `/${type}`, params), { auth: false }),

  /* 笔记：挂在磁贴上的正文，磁贴只做入口 */
  notes: (itemId) => request(routeUrl(routes.notes, '', { item_id: itemId })),
  createNote: (data) => post(routes.notes, data),
  updateNote: (id, data) => post(routeUrl(routes.notes, `/${id}`), data),
  deleteNote: (id) => request(routeUrl(routes.notes, `/${id}`), { method: 'DELETE' }),

  /* 壁纸图库：管理员在后台放进去的，只读已启用的 */
  wallpapers: () => request(routes.wallpapers, { auth: false }),
  hotSources: () => request(routes.hotSources, { auth: false }),

  previewData: (data) => post(routeUrl(routes.dataExport.replace(/export(?=\?|$)/, 'preview')), data),
  commitData: (data) => post(routeUrl(routes.dataExport.replace(/export(?=\?|$)/, 'commit')), data),
  migrateData: (data) => post(routeUrl(routes.dataExport.replace(/export(?=\?|$)/, 'migrate')), data),
  snapshots: () => request(routeUrl(routes.userlib.replace(/userlib(?=\?|$)/, 'snapshots'))),
  createSnapshot: (scope) => post(routeUrl(routes.userlib.replace(/userlib(?=\?|$)/, 'snapshots')), { scope }),
  snapshot: (id) => request(routeUrl(routes.userlib.replace(/userlib(?=\?|$)/, 'snapshots'), `/${id}`)),
  restoreSnapshot: (id, data) => post(routeUrl(routes.userlib.replace(/userlib(?=\?|$)/, 'snapshots'), `/${id}/restore`), data),
  userlib: (params = {}) => request(routeUrl(routes.userlib, '', params)),
  userlibItem: (id) => request(routeUrl(routes.userlib, `/${id}`)),
  updateUserlib: (id, data) => post(routeUrl(routes.userlib, `/${id}`), data),
  deleteUserlib: (id) => request(routeUrl(routes.userlib, `/${id}`), { method: 'DELETE' }),
  userlibCategories: () => request(routeUrl(routes.userlib, '/categories')),
  saveUserlibCategory: (id, data) => post(routeUrl(routes.userlib, `/categories${id ? '/' + id : ''}`), data),
  deleteUserlibCategory: (id) => request(routeUrl(routes.userlib, `/categories/${id}`), { method: 'DELETE' }),
  operation: (id) => request(routeUrl(routes.userlib.replace(/userlib(?=\?|$)/, 'operations'), `/${id}`)),
  /* 私有书签库 */
  submitUserlib: (data) => post(routes.userlib, data),

  /* 整墙导出与覆盖式导入（封面页、磁贴、笔记） */
  exportData: () => request(routes.dataExport),
  importData: (data) => post(routes.dataImport, { data }),
}

// 非幂等写入结果未知时必须先重新读取数据再由用户决定；同一在途请求共用 Promise。
// 更新/删除可重试相同目标值，创建、相对排序和覆盖导入不可盲目重放。
const unsafeWrites = new Set(['createItem', 'createPage', 'createNote', 'createFolder', 'importData', 'movePage'])
const writeShapes = {
  saveSettings: { settings: 'object' }, createItem: { item: 'object' }, updateItem: { item: 'object' },
  deleteItem: { removed: 'array' }, restoreItems: { items: 'array', notes: 'array', restored: 'object' },
  createPage: { page: 'object', pages: 'array' }, updatePage: { page: 'object', pages: 'array' },
  deletePage: { pages: 'array', removed: 'array' }, movePage: { pages: 'array' },
  moveItem: { item: 'object', items: 'array' }, placeItem: { items: 'array' }, layoutItems: { items: 'array' },
  createFolder: { folder: 'object', items: 'array' }, dissolveFolder: { items: 'array', removed: 'array' },
  createNote: { note: 'object' }, updateNote: { note: 'object' }, deleteNote: { id: 'number' },
  importData: { pages: 'array', items: 'array', dock: 'array', imported: 'object' },
}
for (const [name, shape] of Object.entries(writeShapes)) {
  const sendWrite = api[name]
  api[name] = (...args) => {
    const key = `${cfg.userId || 0}:${name}:${JSON.stringify(args)}`
    if (uncertainWrites.has(key)) return Promise.reject(uncertainWrites.get(key))
    if (unsafeWrites.has(name) && pendingWrites.has(key)) return pendingWrites.get(key)
    const pending = (async () => {
      try {
        const result = await sendWrite(...args)
        const valid = result && Object.entries(shape).every(([field, type]) => type === 'array' ?
          Array.isArray(result[field]) : type === 'object' ? result[field] && typeof result[field] === 'object' && !Array.isArray(result[field]) :
            typeof result[field] === type) && ['item', 'note', 'page', 'folder'].every((field) => !shape[field] ||
              (Number.isInteger(result[field].id) && result[field].id !== 0))
        if (!valid) throw new ApiError('响应不完整，操作结果尚未确认', 0, 'uptab_invalid_response')
        return result
      } catch (error) {
        if (unsafeWrites.has(name) && failureDetails(error).outcome === 'unknown') {
          const blocked = new ApiError(`${error.message}；请刷新核对结果后再操作`, error.status, error.code, { ...error.details, outcome: 'unknown' })
          uncertainWrites.set(key, blocked)
          throw blocked
        }
        throw error
      } finally { pendingWrites.delete(key) }
    })()
    if (unsafeWrites.has(name)) pendingWrites.set(key, pending)
    return pending
  }
}

/* 给 localSource 用：游客态也要读几条公共数据（/preset），走同一套兜底，
 * 否则 nginx 不认 /wp-json 的站上，游客拿不到默认设置与配额。 */
export const get = (url, options) => request(url, { ...options, auth: false })

/**
 * 换掉 nonce。
 *
 * HTML 里那枚是 PHP 渲染时写进去的，页面被缓存过就可能是十几小时前的 ——
 * WP 的 nonce 12-24 小时轮换一次，过期的 nonce 会让所有写操作 403。
 * 会话探测会带回新的一枚，在这里换掉，后续请求都用它。
 */
export function setNonce(value) {
  cfg.nonce = value || ''
}

/** 所有调用方共享探测结果，上传与抓取也不再读取过期的 HTML 判断。 */
export function setSession(session) {
  if (Number(cfg.userId || 0) !== Number(session.user_id || 0)) uncertainWrites.clear()
  cfg.userId = Number(session.user_id || 0)
  cfg.guest = !(Number(session.user_id) > 0)
  setNonce(cfg.guest ? '' : session.nonce)
}
