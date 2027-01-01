/**
 * 游客模式的本地数据源。
 *
 * 与 api.js「同签名」—— store.js 里那一堆 api.xxx 调用一行都不用改，
 * 只要在顶层按登录态换一个对象（见 store.js 开头的 dataSource）。
 *
 * 三条规矩：
 *   1. 只写浏览器：结构化数据落 localStorage，壁纸图片落 IndexedDB（见 wallpaperStore.js）。
 *      写操作一个字节都不上传；只有「读公共数据」才转调服务器（第六节）。
 *   2. 形状照抄后端：每个方法的返回值与 uptab/v1 一一对应，连 sort_order
 *      这类容易被漏掉的键都一样 —— 前端 applyPatch 是按这个形状消费的。
 *   3. 口径照抄既有实现：排序复用 store.js 的 renumber 规则，自由布局复用
 *      grid/freelayout.js，两边算出同一个顺序。
 *
 * id 用负数：一眼能看出是本地数据，且与服务器 id 永不可能撞。
 */

import { buildImportPlan } from '../transfer/importPlan.js'
import { todoMetadata } from './todoMetadata.js'
import { createLocalBulk, localFingerprint } from './localBulk.js'
import { createLocalUserlib } from './localUserlib.js'
import { layoutFree, reorderFree } from '../grid/freelayout.js'
import { api as remoteApi, ApiError, get } from '../api.js'
import {
  GUEST_PAGES,
  GUEST_DOCK,
  GUEST_DEFAULTS,
  GUEST_LIMITS,
  FAVICON_FALLBACK,
} from './preset.js'

const STORE_KEY = 'uptab.guest.data'
const PRESET_TIMEOUT = 2500

let db = null
let writeQueue = Promise.resolve()
let defaultsRef = { ...GUEST_DEFAULTS }
let limitsRef = { ...GUEST_LIMITS }

/* ---------- 小工具 ---------- */

function num(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** 格坐标：给了非负数才算「定过位」，其余一律 -1（与后端一致）。 */
function pos(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : -1
}

const phpString = (value) => value == null ? '' : typeof value === 'boolean' ? (value ? '1' : '') : String(value)
const phpBool = (value) => !!value && value !== '0'

function textValue(value, limit) {
  const plain = phpString(value).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '').trim()
  return Array.from(plain).slice(0, limit).join('')
}

function noteContent(value) {
  return Array.from(phpString(value).replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim()).slice(0, 20000).join('')
}

function cleanUrl(value) {
  let url = phpString(value).trim().replace(/ /g, '%20').replace(/[\x00-\x20<>"\x7F]/g, '')
  const scheme = url.match(/^([a-z][a-z0-9+.-]*):/i)
  if (scheme && !['http', 'https', 'ftp', 'ftps', 'mailto', 'news', 'irc', 'irc6', 'ircs', 'gopher', 'nntp', 'feed', 'telnet', 'mms', 'rtsp', 'sms', 'svn', 'tel', 'fax', 'xmpp', 'webcal', 'urn'].includes(scheme[1].toLowerCase())) return ''
  if (url && !scheme && !/^[/?#]/.test(url) && !/^[a-z0-9-]+?\.php/i.test(url)) url = 'http://' + url
  return url.replace(/%0[ad]/gi, '')
}

function fail(message, code = 'uptab_invalid_input') {
  const status = code === 'uptab_local_storage_failed' ? 507 : code.endsWith('_missing') ? 404 : 400
  return new ApiError(message, status, code, { outcome: 'failed' })
}

function checkQuotas(items, notes) {
  const counts = {
    items: items.length,
    folders: items.filter((one) => one.kind === 'folder').length,
    widgets: items.filter((one) => one.kind === 'widget').length,
    dock: items.filter((one) => one.zone === 'dock').length,
    notes: notes.length,
  }
  for (const [kind, count] of Object.entries(counts)) {
    if (count > num(limitsRef[kind], GUEST_LIMITS[kind])) {
      throw fail('数据数量超过上限，请减少内容后重试', `uptab_${kind}_full`)
    }
  }
}

/** 校验完整引用图后才允许替换；与服务端共用测试场景。 */
function validateImport(data, restoring = false) {
  if (!data || data.format !== 'uptab-nav') throw fail('这不是 uptab 导出的文件', 'uptab_import_format')
  if (data.schema !== 1) throw fail('不支持这个文件版本', 'uptab_import_schema')
  const pages = data.pages
  const items = data.items
  const notes = data.notes === undefined ? [] : data.notes
  if (![pages, items, notes].every(Array.isArray)) throw fail('导入数据结构无效', 'uptab_import_shape')
  for (const row of [...pages, ...items, ...notes]) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw fail('导入数据行无效', 'uptab_import_shape')
    for (const key of ['title', 'url', 'icon', 'content']) {
      if (key in row && typeof row[key] !== 'string') throw fail('导入字段类型无效', 'uptab_import_shape')
    }
  }
  if (!pages.length) throw fail('文件里没有页签', 'uptab_import_empty')
  if (pages.length > num(limitsRef.pages, 12)) throw fail('页签数量超过上限', 'uptab_import_pages')
  if (items.length > num(restoring ? limitsRef.items : limitsRef.import, restoring ? 800 : 500)) throw fail('导入磁贴数量超过上限', 'uptab_import_items')

  const rows = items.map((raw) => ({ ...raw, kind: raw.kind ?? 'bookmark', zone: raw.zone ?? 'grid',
    page_index: raw.page_index ?? 0, parent_index: raw.parent_index ?? -1 }))
  const invalid = () => { throw fail('导入数据存在无效的页签、父子或笔记引用', 'uptab_import_reference') }
  rows.forEach((row, index) => {
    if (!['bookmark', 'folder', 'widget'].includes(row.kind) || !['grid', 'dock'].includes(row.zone)) invalid()
    if (!Number.isInteger(row.page_index) || !pages[row.page_index]) invalid()
    if (!Number.isInteger(row.parent_index) || row.parent_index < -1) invalid()
    if (row.zone === 'dock' && (row.kind !== 'bookmark' || row.parent_index !== -1)) invalid()
    if (row.kind === 'widget' && !/^[a-z0-9_]{1,32}$/.test(String(row.payload?.widget_type || '').trim().toLowerCase())) invalid()
    if (row.parent_index >= 0) {
      const parent = rows[row.parent_index]
      if (row.parent_index === index || row.kind !== 'bookmark' || row.zone !== 'grid' || !parent ||
        parent.kind !== 'folder' || parent.zone !== 'grid' || parent.parent_index !== -1 || parent.page_index !== row.page_index) invalid()
    }
  })
  notes.forEach((note) => {
    todoMetadata(note)
    const owner = Number.isInteger(note.item_index) ? rows[note.item_index] : null
    if (!owner || owner.kind !== 'widget' || String(owner.payload?.widget_type || '').trim().toLowerCase() !== 'note') invalid()
  })
  checkQuotas(rows, notes)
  return { pages, items: rows, notes }
}

function faviconOf(template, url) {
  const tpl = String(template || '').trim() || FAVICON_FALLBACK
  const target = String(url || '').trim()

  if (!tpl || !target) {
    return ''
  }

  return tpl.replace('%url%', encodeURIComponent(target))
}

/* ---------- 落盘 ---------- */

function blank() {
  return {
    schema: 1,
    pages: [],
    items: [],
    settings: {},
    notes: [],
    userlib: [], categories: [], operations: {}, revision: 0,
    seq: { page: 0, item: 0, note: 0 },
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const data = raw ? JSON.parse(raw) : null

    if (raw && (!data || data.schema !== 1 || !Array.isArray(data.pages) || !data.pages.length ||
      !Array.isArray(data.items) || !Array.isArray(data.notes))) {
      throw fail('本地数据格式无效，已保留原内容，请先备份后处理', 'uptab_local_data_invalid')
    }
    return data
  } catch (err) {
    if (err instanceof ApiError) throw err
    throw fail('无法读取本地数据，原内容未被覆盖，请检查浏览器存储', 'uptab_local_storage_failed')
  }
}

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(db))
  } catch (err) {
    throw fail('本地存储写入失败，操作尚未保存，请清理空间后重试', 'uptab_local_storage_failed')
  }
}

function newId(kind) {
  db.seq[kind] = num(db.seq[kind], 0) - 1

  return db.seq[kind]
}

/* ---------- 形状 ---------- */

function normalizePayload(raw, kind = 'bookmark') {
  const src = raw && typeof raw === 'object' ? raw : {}
  const out = {
    mode: ['icon', 'text', 'upload'].includes(src.mode) ? src.mode : 'icon',
    glyph: textValue(src.glyph, 2),
    color: /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(phpString(src.color)) ? src.color : '',
    margin: Math.max(0, Math.min(40, Math.trunc(num(src.margin, 0)))),
    desc: textValue(src.desc, 200),
  }

  // 组件磁贴：后端只认 payload.widget_type，config 是一层扁平的标量。
  if (kind === 'widget') {
    const type = phpString(src.widget_type).trim().toLowerCase()
    if (!/^[a-z0-9_]{1,32}$/.test(type)) return {}
    const widget = { widget_type: type, config: {} }

    const cfg = src.config && typeof src.config === 'object' ? src.config : {}

    Object.keys(cfg).forEach((key) => {
      const normalizedKey = key.toLowerCase()
      if (!/^[a-z0-9_]{1,32}$/.test(normalizedKey)) {
        return
      }

      const value = cfg[key]

      if (typeof value === 'boolean' || typeof value === 'number') {
        widget.config[normalizedKey] = value
      } else if (typeof value === 'string') {
        widget.config[normalizedKey] = textValue(value, 300)
      }
    })
    return widget
  }
  if (out.mode === 'text' && !out.glyph) out.mode = 'icon'
  return out
}

/** 一行磁贴的完整形状，键名与 cast_item 对齐。 */
function makeItem(part) {
  const kind = part.kind === 'folder' ? 'folder' : part.kind === 'widget' ? 'widget' : 'bookmark'
  return {
    id: part.id === undefined ? newId('item') : num(part.id, 0),
    page_id: num(part.page_id, 0),
    parent_id: num(part.parent_id, 0),
    zone: part.zone === 'dock' ? 'dock' : 'grid',
    kind,
    source: part.source === 'library' ? 'library' : 'private',
    site_id: num(part.site_id, 0),
    title: textValue(part.title, 160),
    url: cleanUrl(part.url),
    icon: cleanUrl(part.icon),
    w: [1, 2, 4].includes(num(part.w, 1)) ? num(part.w, 1) : 1,
    h: [1, 2].includes(num(part.h, 1)) ? num(part.h, 1) : 1,
    pos_x: pos(part.pos_x),
    pos_y: pos(part.pos_y),
    sort_order: Math.max(0, Math.trunc(num(part.sort_order, 0))),
    payload: normalizePayload(part.payload, kind),
    desc: '',
    dead: false,
  }
}

function bySort(a, b) {
  return a.sort_order - b.sort_order || Math.abs(a.id) - Math.abs(b.id)
}

/** 一组磁贴：同页、同区域、同父级，按排序。口径与后端 normalize_group 一致。 */
function groupOf(pageId, zone, parentId) {
  const wantPage = num(pageId, 0)
  const wantParent = num(parentId, 0)
  const wantZone = zone === 'dock' ? 'dock' : 'grid'

  return db.items
    .filter((one) => {
      if (wantZone === 'dock') {
        return one.zone === 'dock'
      }

      return one.zone !== 'dock' && num(one.page_id) === wantPage && num(one.parent_id) === wantParent
    })
    .sort(bySort)
}

/** 一组的深拷贝，用来当返回值（免得调用方改到内存态）。 */
function groupItems(pageId, zone, parentId) {
  return JSON.parse(JSON.stringify(groupOf(pageId, zone, parentId)))
}

function gridItems() {
  return db.items.filter((one) => one.zone !== 'dock')
    .sort((a, b) => Math.abs(num(a.page_id)) - Math.abs(num(b.page_id)) || bySort(a, b))
    .map((one) => JSON.parse(JSON.stringify(one)))
}

function findItem(id) {
  return db.items.find((one) => num(one.id) === num(id)) || null
}

/** 把一组的 sort_order 重新编成 0..n-1。与后端 normalize_group 同一口径。 */
function renumberGroup(pageId, zone, parentId) {
  groupOf(pageId, zone, parentId).forEach((one, index) => {
    one.sort_order = index
  })
}

/* ---------- 预设起始页 ---------- */

function seed(faviconTemplate) {
  const fresh = blank()
  const pages = []
  const items = []

  GUEST_PAGES.forEach((page, pageIndex) => {
    const pageId = num(fresh.seq.page, 0) - 1
    fresh.seq.page = pageId
    pages.push({ id: pageId, title: page.title, icon: page.icon, order: pageIndex })

    page.sites.forEach((site, siteIndex) => {
      const itemId = num(fresh.seq.item, 0) - 1
      fresh.seq.item = itemId
      items.push(
        makeItem({
          id: itemId,
          page_id: pageId,
          zone: 'grid',
          kind: 'bookmark',
          source: 'private',
          title: site.title,
          url: site.url,
          icon: faviconOf(faviconTemplate, site.url),
          sort_order: siteIndex,
        })
      )
    })
  })

  fresh.pages = pages
  fresh.items = items
  fresh.settings = mergeSettings({})

  /*
   * 底栏也铺几条。它与页签同级、挂在 items 表里（zone='dock', page_id=0），
   * 所以照 grid 那批的做法再走一遍，只是排序与上限用 dock 的。
   * 不给的话游客打开就是一根空玻璃条，看着像坏了。
   */
  guestDockPreset(faviconTemplate).slice(0, num(limitsRef.dock, 16)).forEach((site) => {
    fresh.items.push(
      makeItem({
        id: fresh.seq.item - 1,
        page_id: 0,
        zone: 'dock',
        kind: 'bookmark',
        source: 'private',
        title: site.title,
        url: site.url,
        icon: site.icon,
        sort_order: site.sort_order,
      })
    )
    fresh.seq.item -= 1
  })

  return fresh
}

/**
 * 底栏预设。服务器下发的那份优先（`uptabConfig.guestDock`，图标已由 PHP 拼好），
 * 拿不到（断网、接口没上线）才落回内置副本，自己按 favicon 模板拼图标。
 * 权威源在 class-store.php 的 guest_dock_preset()，这里只是兜底。
 */
function guestDockPreset(faviconTemplate) {
  const fromServer =
    window.uptabConfig && Array.isArray(window.uptabConfig.guestDock) ? window.uptabConfig.guestDock : null

  if (fromServer && fromServer.length) {
    return fromServer.map((one, index) => ({
      title: String(one.title || ''),
      url: String(one.url || ''),
      icon: String(one.icon || '') || faviconOf(faviconTemplate, String(one.url || '')),
      sort_order: index,
    }))
  }

  return GUEST_DOCK.map((one, index) => ({
    title: one.title,
    url: one.url,
    icon: faviconOf(faviconTemplate, one.url),
    sort_order: index,
  }))
}

/** 与 PHP 的 merge_settings 同口径：只认已知键，类型按默认值对齐。 */
function mergeSettings(saved) {
  const src = saved && typeof saved === 'object' ? saved : {}
  const out = {}

  Object.keys(defaultsRef).forEach((key) => {
    const fallback = defaultsRef[key]

    if (!(key in src)) {
      out[key] = fallback
      return
    }

    const value = src[key]

    if (typeof fallback === 'boolean') {
      out[key] = phpBool(value)
    } else if (typeof fallback === 'number') {
      out[key] = Number.isInteger(fallback) ? Math.trunc(num(value, fallback)) : num(value, fallback)
    } else {
      out[key] = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? phpString(value) : ''
    }
  })

  return out
}

/* ---------- 公共只读数据（转调服务器） ---------- */

async function fetchPreset() {
  const url = (window.uptabConfig && window.uptabConfig.routes && window.uptabConfig.routes.preset) || ''

  if (!url) {
    return null
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), PRESET_TIMEOUT) : 0

  try {
    // 走 api.js 的 get：它会在 /wp-json 被服务器挡住时自动换 index.php?rest_route= 再试一次。
    const body = await get(url, { signal: controller ? controller.signal : undefined })

    return body && typeof body === 'object' ? body : null
  } catch (err) {
    // 断网、超时、接口还没上线 —— 都用内置兜底，不影响游客使用。
    return null
  } finally {
    clearTimeout(timer)
  }
}

function readPreset(body) {
  if (!body) {
    return ''
  }

  if (body.defaults && typeof body.defaults === 'object') {
    defaultsRef = { ...GUEST_DEFAULTS, ...body.defaults }
  }

  if (body.limits && typeof body.limits === 'object') {
    limitsRef = { ...GUEST_LIMITS, ...body.limits }
  }

  return String(body.favicon_api || '')
}

/* ---------- 对外的数据源 ---------- */

export const localApi = {
  /* ----- 读 ----- */

  async bootstrap() {
    await writeQueue
    const body = await fetchPreset()
    const faviconTemplate = readPreset(body) || FAVICON_FALLBACK

    const saved = load()

    if (saved && Array.isArray(saved.pages) && saved.pages.length) {
      db = {
        schema: 1,
        userlib: saved.userlib || [], categories: saved.categories || [], operations: saved.operations || {}, revision: num(saved.revision),
        pages: saved.pages,
        items: saved.items.map((one) => makeItem(one)),
        settings: mergeSettings(saved.settings),
        notes: Array.isArray(saved.notes) ? saved.notes : [],
        seq: {
          page: num(saved.seq && saved.seq.page, -9999),
          item: num(saved.seq && saved.seq.item, -99999),
          note: num(saved.seq && saved.seq.note, -9999),
          userlib: num(saved.seq?.userlib, -9999), category: num(saved.seq?.category, -9999),
        },
      }
    } else {
      db = seed(faviconTemplate)
      persist()
    }

    // grid 与 dock 只差一个 zone，跟后端 bootstrap 一样在这里拆开。
    return {
      user: null,
      version: 'guest', revision: db.revision,
      pages: db.pages.map((one) => ({ ...one })),
      settings: { ...db.settings },
      defaults: { ...defaultsRef },
      limits: { ...limitsRef },
      items: gridItems(),
      dock: groupItems(0, 'dock', 0),
      library: { available: true },
    }
  },

  async saveSettings(data) {
    db.settings = mergeSettings({ ...db.settings, ...(data && typeof data === 'object' ? data : {}) })

    return { settings: { ...db.settings } }
  },

  async pages() {
    return db.pages.map((one) => ({ ...one }))
  },

  async exportData() {
    return serializeDesktop(db)
  },

  async importData(payload) {
    const { pages: rawPages, items: rawItems, notes: rawNotes } = validateImport(payload)
    await localApi.createSnapshot('desktop')

    const fresh = blank()
    const pageIds = []

    rawPages.forEach((page, i) => {
      const id = num(fresh.seq.page, 0) - 1
      fresh.seq.page = id
      pageIds[i] = id

      fresh.pages.push({
        id,
        title: textValue(page.title, 40) || `页 ${i + 1}`,
        icon: String((page && page.icon) || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32),
        order: i,
      })
    })

    const itemIds = []
    const parents = []

    rawItems.forEach((item, i) => {
      const raw = item && typeof item === 'object' ? item : {}
      const id = num(fresh.seq.item, 0) - 1
      fresh.seq.item = id
      itemIds[i] = id
      parents[i] = num(raw.parent_index, -1)

      const zone = raw.zone === 'dock' ? 'dock' : 'grid'
      const pageRef = num(raw.page_index, 0)
      const pageId = pageIds[pageRef] !== undefined ? pageIds[pageRef] : pageIds[0]

      fresh.items.push(
        makeItem({
          id,
          page_id: zone === 'dock' ? 0 : pageId,
          parent_id: 0,
          zone,
          kind: raw.kind,
          source: raw.source,
          site_id: raw.site_id,
          title: textValue(raw.title, 160) || (raw.kind === 'widget' ? '' : '未命名'),
          url: String(raw.url || ''),
          icon: String(raw.icon || ''),
          w: raw.w,
          h: raw.h,
          pos_x: raw.pos_x,
          pos_y: raw.pos_y,
          sort_order: num(raw.sort_order, i),
          payload: raw.payload,
        })
      )
    })

    parents.forEach((ref, i) => {
      if (ref < 0 || itemIds[ref] === undefined) {
        return
      }

      const row = fresh.items[i]

      if (row) {
        row.parent_id = itemIds[ref]
      }
    })

    const notes = []

    rawNotes.forEach((note) => {
      const raw = note && typeof note === 'object' ? note : {}
      const ref = num(raw.item_index, -1)

      if (itemIds[ref] === undefined) {
        return
      }

      const id = num(fresh.seq.note, 0) - 1
      fresh.seq.note = id

      notes.push({ ...todoMetadata(raw),
        id,
        item_id: itemIds[ref],
        title: textValue(raw.title, 160),
        content: noteContent(raw.content),
        type: raw.type === 'todo' ? 'todo' : 'note',
        checked: phpBool(raw.checked),
        sort_order: Math.max(0, Math.trunc(num(raw.sort_order, 0))),
      })
    })

    fresh.settings = mergeSettings(db ? db.settings : {})
    fresh.notes = notes

    db = fresh

    return {
      pages: db.pages.map((one) => ({ ...one })),
      items: gridItems(),
      dock: db.items.filter((one) => one.zone === 'dock').map((one) => ({ ...one, payload: { ...one.payload } })),
      imported: { pages: rawPages.length, items: rawItems.length, notes: notes.length },
    }
  },

  /* ----- 磁贴 ----- */

  async itemSnapshot(id) {
    const item = findItem(id)
    if (!item) throw fail('这枚磁贴不在了', 'uptab_item_missing')
    const items = db.items.filter((one) => num(one.id) === num(id) ||
      (item.kind === 'folder' && num(one.parent_id) === num(id)))
    const ids = new Set(items.map((one) => num(one.id)))
    return JSON.parse(JSON.stringify({
      items,
      notes: db.notes.filter((one) => ids.has(num(one.item_id))).sort(bySort),
    }))
  },

  async createItem(payload) {
    const raw = payload && typeof payload === 'object' ? payload : {}
    const kind = raw.source === 'library' ? 'bookmark' : raw.kind === 'folder' ? 'folder' : raw.kind === 'widget' ? 'widget' : 'bookmark'
    const zone = raw.zone === 'dock' ? 'dock' : 'grid'
    const pageId = zone === 'dock' ? 0 : num(raw.page_id, 0)
    if (zone === 'dock' && kind !== 'bookmark') throw fail('底栏只能放书签', 'uptab_dock_bookmark_only')
    if (db.items.length >= num(limitsRef.items, 800)) throw fail('磁贴数量已达上限', 'uptab_items_full')
    if (kind === 'widget' && db.items.filter((one) => one.kind === kind).length >= num(limitsRef.widgets, 40)) throw fail('组件数量已达上限', 'uptab_widgets_full')
    if (kind === 'folder' && db.items.filter((one) => one.kind === kind).length >= num(limitsRef.folders, 80)) throw fail('文件夹数量已达上限', 'uptab_folders_full')
    if (zone === 'grid' && !db.pages.some((page) => num(page.id) === pageId)) throw fail('这个页签不存在', 'uptab_bad_page')
    if (zone === 'dock' && db.items.filter((one) => one.zone === 'dock').length >= num(limitsRef.dock, 16)) {
      throw fail('底栏已达上限', 'uptab_dock_full')
    }
    if (!textValue(raw.title, 160)) throw fail('请填名称', 'uptab_no_title')
    if (kind === 'bookmark' && !cleanUrl(raw.url)) throw fail('请填网址', 'uptab_no_url')
    if (raw.source === 'library' && !(num(raw.site_id) > 0)) throw fail('没有指定要添加的网址', 'uptab_no_site')
    if (kind === 'widget' && !normalizePayload(raw.payload, kind).widget_type) throw fail('没有指定组件类型', 'uptab_no_widget_type')

    const parentId = num(raw.parent_id)
    if (parentId) { const parent = findItem(parentId); if (!parent || parent.kind !== 'folder' || parent.page_id !== pageId || parent.parent_id || zone !== 'grid' || kind !== 'bookmark') throw fail('目标文件夹不在当前页签中', 'uptab_bad_parent') }
    const group = groupOf(pageId, zone, parentId)
    const item = makeItem({
      parent_id: parentId,
      page_id: pageId,
      zone,
      kind,
      source: raw.source,
      site_id: raw.site_id,
      title: raw.title,
      url: raw.url,
      icon: raw.icon,
      w: raw.w,
      h: raw.h,
      pos_x: raw.pos_x,
      pos_y: raw.pos_y,
      sort_order: group.length ? num(group[group.length - 1].sort_order, -1) + 1 : 0,
      payload: raw.payload,
    })

    db.items.push(item)

    return { item: { ...item, payload: { ...item.payload } } }
  },

  async updateItem(id, data) {
    const item = findItem(id)

    if (!item) {
      throw fail('这枚磁贴不在了', 'uptab_item_missing')
    }

    const raw = data && typeof data === 'object' ? data : {}

    if (raw.title !== undefined) {
      if (!textValue(raw.title, 160)) throw fail('请填名称', 'uptab_no_title')
      item.title = textValue(raw.title, 160)
    }
    if (raw.url !== undefined) {
      if (!cleanUrl(raw.url)) throw fail('请填网址', 'uptab_no_url')
      item.url = cleanUrl(raw.url)
    }
    if (raw.icon !== undefined) item.icon = cleanUrl(raw.icon)
    if (raw.w !== undefined) item.w = [1, 2, 4].includes(num(raw.w, 1)) ? num(raw.w, 1) : item.w
    if (raw.h !== undefined) item.h = [1, 2].includes(num(raw.h, 1)) ? num(raw.h, 1) : item.h
    if (raw.payload !== undefined) {
      const payload = normalizePayload(raw.payload, item.kind)
      if (item.kind === 'widget' && !payload.widget_type) throw fail('没有指定组件类型', 'uptab_no_widget_type')
      if (payload.widget_type !== 'note' && db.notes.some((note) => num(note.item_id) === num(item.id))) throw fail('仍有笔记关联，不能更换组件类型', 'uptab_bad_note')
      item.payload = payload
    }


    return { item: { ...item, payload: { ...item.payload } } }
  },

  async deleteItem(id) {
    const item = findItem(id)

    if (!item) {
      throw fail('这枚磁贴不在了', 'uptab_item_missing')
    }

    const snapshot = await localApi.itemSnapshot(id)

    const removed = [num(item.id)]

    // 文件夹连里面的书签一起删。
    if (item.kind === 'folder') {
      db.items.forEach((one) => {
        if (num(one.parent_id) === num(item.id)) {
          removed.push(num(one.id))
        }
      })
    }

    const gone = new Set(removed)
    const pageId = num(item.page_id)
    const zone = item.zone
    const parentId = num(item.parent_id)

    db.items = db.items.filter((one) => !gone.has(num(one.id)))
    db.notes = db.notes.filter((one) => !gone.has(num(one.item_id)))

    renumberGroup(pageId, zone, parentId)

    return { item: { ...item, payload: { ...item.payload } }, removed, snapshot,
      items: groupItems(pageId, zone, parentId) }
  },

  async restoreItems(data) {
    const rows = data && Array.isArray(data.items) ? data.items : []
    const notes = data?.notes === undefined ? [] : data.notes
    if (!rows.length || !Array.isArray(notes) || rows.some((row) => !row || !Number.isInteger(row.id) || row.id >= 0)) {
      throw fail('没有有效的恢复快照', 'uptab_bad_restore')
    }
    const rowIds = new Set(rows.map((row) => num(row.id)))
    if (rowIds.size !== rows.length) throw fail('磁贴快照的 ID 重复', 'uptab_bad_restore')
    rows.forEach((row) => {
      if (row.kind === 'widget' && !normalizePayload(row.payload, 'widget').widget_type) {
        throw fail('恢复快照没有有效的组件类型', 'uptab_bad_restore')
      }
      if (row.zone === 'dock' && (row.kind !== 'bookmark' || num(row.parent_id))) {
        throw fail('底栏只能恢复独立书签', 'uptab_bad_restore')
      }
      if (row.zone !== 'dock' && !db.pages.some((page) => num(page.id) === num(row.page_id))) {
        throw fail('原页签不在了，无法恢复', 'uptab_bad_page')
      }
      if (num(row.parent_id)) {
        const parent = rows.find((one) => num(one.id) === num(row.parent_id)) || findItem(row.parent_id)
        if (row.kind !== 'bookmark' || !parent || parent.kind !== 'folder' || num(parent.parent_id) ||
          parent.zone !== 'grid' || num(parent.page_id) !== num(row.page_id)) {
          throw fail('原文件夹不在了或归属不符，无法恢复', 'uptab_bad_parent')
        }
      }
    })
    const noteIds = new Set()
    if (notes.some((note) => {
      if (!note || !Number.isInteger(note.id) || note.id >= 0 || noteIds.has(note.id)) return true
      noteIds.add(note.id)
      const owner = note && rows.find((row) => num(row.id) === num(note.item_id))
      return !owner || owner.kind !== 'widget' || String(owner.payload?.widget_type || '').trim().toLowerCase() !== 'note'
    })) throw fail('笔记没有对应的恢复笔记组件', 'uptab_bad_note')
    checkQuotas(db.items.concat(rows.filter((row) => !findItem(row.id))),
      db.notes.concat(notes.filter((note) => !db.notes.some((one) => num(one.id) === num(note.id)))))

    const touched = new Set()
    const mapping = {}

    rows.slice().sort(bySort).forEach((row) => {
      mapping[row.id] = num(row.id)
      if (findItem(row.id)) {
        return
      }

      const item = makeItem({
        ...row,
        id: num(row.id, 0),
      })

      // 负 id 是本地自己发的，不会被占；原样插回去，父级靠旧 id 自然牵上。
      const group = groupOf(item.page_id, item.zone, item.parent_id)
      group.splice(Math.max(0, Math.min(group.length, num(item.sort_order))), 0, item)
      group.forEach((one, index) => { one.sort_order = index })
      db.items.push(item)
      db.seq.item = Math.min(num(db.seq.item), item.id)
      touched.add(`${item.zone}:${num(item.page_id)}:${num(item.parent_id)}`)
    })

    touched.forEach((key) => {
      const [zone, pageId, parentId] = key.split(':')
      renumberGroup(num(pageId), zone, num(parentId))
    })

    notes.forEach((note) => {
    todoMetadata(note)
      if (!db.notes.some((one) => num(one.id) === num(note.id))) {
        db.notes.push({ ...todoMetadata(note), id: note.id, item_id: mapping[note.item_id], title: textValue(note.title, 160),
          content: noteContent(note.content), type: note.type === 'todo' ? 'todo' : 'note',
          checked: phpBool(note.checked), sort_order: Math.max(0, Math.trunc(num(note.sort_order))) })
        db.seq.note = Math.min(num(db.seq.note), num(note.id))
      }
    })

    const changed = db.items.filter((item) => rowIds.has(num(item.id)) ||
      touched.has(`${item.zone}:${num(item.page_id)}:${num(item.parent_id)}`))
    return JSON.parse(JSON.stringify({
      items: changed, restored: mapping,
      notes: db.notes.filter((note) => rowIds.has(num(note.item_id))).sort(bySort),
    }))
  },

  async moveItem(id, args) {
    const item = findItem(id)
    if (!item) throw fail('这枚磁贴不在了', 'uptab_item_missing')
    const raw = args && typeof args === 'object' ? args : {}
    const zone = raw.zone === undefined ? item.zone : raw.zone === 'dock' ? 'dock' : 'grid'
    let pageId = zone === 'dock' ? 0 : num(raw.page_id, item.page_id)
    const parentId = zone === 'dock' ? 0 : num(raw.parent_id, item.parent_id)
    const beforeId = num(raw.before_id, 0)
    const fromPage = num(item.page_id)
    const fromZone = item.zone
    const fromParent = num(item.parent_id)
    if (zone === 'dock') {
      if (item.kind !== 'bookmark') throw fail('底栏只能放书签', 'uptab_dock_bookmark_only')
      if (fromZone !== 'dock' && groupOf(0, 'dock', 0).length >= num(limitsRef.dock, 16)) throw fail('底栏已满', 'uptab_dock_full')
    } else {
      if (!db.pages.some((page) => num(page.id) === pageId)) throw fail('这个页签不存在', 'uptab_bad_page')
      if (parentId) {
        if (item.kind !== 'bookmark') throw fail('文件夹里只能放书签', 'uptab_no_nest')
        const parent = findItem(parentId)
        if (!parent || parent.kind !== 'folder' || parent.zone !== 'grid' || num(parent.parent_id)) throw fail('这个文件夹不在了', 'uptab_bad_folder')
        pageId = num(parent.page_id)
      }
    }
    const movedGroup = fromZone !== zone || fromPage !== pageId || fromParent !== parentId
    if (!movedGroup && (!beforeId || beforeId === num(item.id))) return { item: { ...item }, items: [], removed: [] }
    item.page_id = pageId
    item.zone = zone
    item.parent_id = parentId
    if (movedGroup) { item.pos_x = -1; item.pos_y = -1 }
    const movedChildren = []
    if (item.kind === 'folder' && (pageId !== fromPage || zone !== fromZone)) {
      db.items.forEach((one) => {
        if (num(one.parent_id) === num(item.id)) {
          one.page_id = pageId
          one.zone = zone
          movedChildren.push(one)
        }
      })
    }
    const group = groupOf(pageId, zone, parentId).filter((one) => num(one.id) !== num(item.id))
    const at = beforeId ? group.findIndex((one) => num(one.id) === beforeId) : -1
    group.splice(at < 0 ? group.length : at, 0, item)
    group.forEach((one, index) => { one.sort_order = index })
    const removed = []
    if (movedGroup) {
      renumberGroup(fromPage, fromZone, fromParent)
      if (fromParent && !groupOf(fromPage, fromZone, fromParent).length) {
        db.items = db.items.filter((one) => num(one.id) !== fromParent)
        removed.push(fromParent)
        renumberGroup(fromPage, 'grid', 0)
      }
    }
    const changed = [...groupOf(pageId, zone, parentId), ...groupOf(fromPage, fromZone, fromParent), ...movedChildren,
      ...(removed.length ? groupOf(fromPage, 'grid', 0) : [])]
    return {
      item: { ...item, payload: { ...item.payload } },
      items: [...new Map(changed.map((one) => [one.id, one])).values()],
      removed,
    }
  },

  async layoutItems(args) {
    const raw = args && typeof args === 'object' ? args : {}
    const pageId = num(raw.page_id, 0)
    const cols = Math.max(1, num(raw.cols, 1))
    const list = groupOf(pageId, 'grid', 0)
    const spots = layoutFree(list, cols)

    list.forEach((one) => {
      const spot = spots.get(num(one.id))

      if (spot) {
        one.pos_x = spot.x
        one.pos_y = spot.y
      }
    })


    return { items: groupItems(pageId, 'grid', 0) }
  },

  async placeItem(id, args) {
    const item = findItem(id)

    if (!item) {
      throw fail('这枚磁贴不在了')
    }

    if (item.zone === 'dock' || num(item.parent_id)) {
      throw fail('底栏和文件夹里的磁贴不参与自由摆放')
    }

    const raw = args && typeof args === 'object' ? args : {}
    const cols = Math.max(1, num(raw.cols, 1))
    const pageId = num(item.page_id)
    const list = groupOf(pageId, 'grid', 0)
    const k = Math.max(0, num(raw.y, 0) * cols + num(raw.x, 0))
    const moved = reorderFree(list, num(item.id), k, cols)

    moved.forEach((spot, movedId) => {
      const one = findItem(movedId)

      if (one) {
        one.pos_x = spot.x
        one.pos_y = spot.y
      }
    })


    return { item: { ...item, payload: { ...item.payload } }, items: groupItems(pageId, 'grid', 0) }
  },

  /* ----- 文件夹 ----- */

  async createFolder(data) {
    const raw = data && typeof data === 'object' ? data : {}
    const a = findItem(raw.a_id)
    const b = findItem(raw.b_id)

    if (!a || !b) throw fail('有书签不在了', 'uptab_item_missing')
    if (num(a.id) === num(b.id) || [a, b].some((one) => one.kind !== 'bookmark' || one.zone !== 'grid' || num(one.parent_id))) {
      throw fail('只能在两个书签之间新建文件夹', 'uptab_folder_needs_two')
    }

    if (num(a.page_id) !== num(b.page_id)) {
      throw fail('两个书签不在同一页', 'uptab_folder_cross_page')
    }
    if (db.items.length >= num(limitsRef.items, 800)) throw fail('磁贴数量已达上限', 'uptab_items_full')
    if (db.items.filter((one) => one.kind === 'folder').length >= num(limitsRef.folders, 80)) throw fail('文件夹数量已达上限', 'uptab_folders_full')

    const folder = makeItem({
      page_id: num(a.page_id),
      zone: 'grid',
      kind: 'folder',
      source: 'private',
      title: '文件夹',
      w: 1,
      h: 1,
      sort_order: a.sort_order,
    })

    db.items.push(folder)
    a.parent_id = num(folder.id)
    b.parent_id = num(folder.id)
    a.sort_order = 0
    b.sort_order = 1
    a.pos_x = a.pos_y = b.pos_x = b.pos_y = -1

    renumberGroup(num(a.page_id), 'grid', 0)

    return {
      folder: { ...folder, payload: { ...folder.payload } },
      items: [
        { ...a, payload: { ...a.payload } },
        { ...b, payload: { ...b.payload } },
      ],
      removed: [],
    }
  },

  async dissolveFolder(id) {
    const folder = findItem(id)

    if (!folder || folder.kind !== 'folder') {
      throw fail('这个文件夹不在了', 'uptab_folder_missing')
    }

    const pageId = num(folder.page_id)

    const group = groupOf(pageId, 'grid', 0)
    const at = group.findIndex((one) => num(one.id) === num(folder.id))
    const children = groupOf(pageId, 'grid', folder.id)
    children.forEach((one) => { one.parent_id = 0; one.pos_x = -1; one.pos_y = -1 })
    group.splice(at, 1, ...children)
    group.forEach((one, index) => { one.sort_order = index })
    db.items = db.items.filter((one) => num(one.id) !== num(folder.id))
    renumberGroup(pageId, 'grid', 0)

    return { items: groupItems(pageId, 'grid', 0), removed: [num(folder.id)] }
  },

  /* ----- 页签 ----- */

  async createPage(data) {
    const raw = data && typeof data === 'object' ? data : {}

    if (db.pages.length >= num(limitsRef.pages, 12)) {
      throw fail('页签数量已达上限', 'uptab_pages_full')
    }

    const title = textValue(raw.title, 40) || '新页'
    const icon = String(raw.icon || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32)
    const order = db.pages.length
    const id = newId('page')

    db.pages.push({ id, title, icon, order })

    return { page: { id, title, icon, order }, pages: db.pages.map((one) => ({ ...one })) }
  },

  async updatePage(id, data) {
    const page = db.pages.find((one) => num(one.id) === num(id))

    if (!page) {
      throw fail('这个页签不在了', 'uptab_page_missing')
    }

    const raw = data && typeof data === 'object' ? data : {}
    const title = textValue(raw.title, 40)

    if (!title) {
      throw fail('页签名称不能为空', 'uptab_no_title')
    }

    page.title = title

    const patch = { id: page.id, title }

    if (raw.icon !== undefined) {
      patch.icon = String(raw.icon || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32)
      page.icon = patch.icon
    }


    return { page: patch, pages: db.pages.map((one) => ({ ...one })) }
  },

  async deletePage(id) {
    const page = db.pages.find((one) => num(one.id) === num(id))

    if (!page) {
      throw fail('这个页签不在了', 'uptab_page_missing')
    }

    if (db.pages.length <= 1) {
      throw fail('至少要留一个页签', 'uptab_last_page')
    }

    // 页里的磁贴一起删（底栏的 page_id 是 0，不受影响）；连带清笔记。
    const gone = db.items.filter((one) => one.zone !== 'dock' && num(one.page_id) === num(page.id)).map((one) => num(one.id))
    const goneSet = new Set(gone)

    db.items = db.items.filter((one) => !goneSet.has(num(one.id)))
    db.notes = db.notes.filter((one) => !goneSet.has(num(one.item_id)))
    db.pages = db.pages.filter((one) => num(one.id) !== num(page.id))
    db.pages.forEach((one, index) => {
      one.order = index
    })


    return { pages: db.pages.map((one) => ({ ...one })), removed: gone }
  },

  async movePage(id, dir) {
    const index = db.pages.findIndex((one) => num(one.id) === num(id))

    if (index < 0) {
      throw fail('这个页签不在了', 'uptab_page_missing')
    }

    const target = dir === 'down' ? index + 1 : index - 1

    if (target >= 0 && target < db.pages.length) {
      const [page] = db.pages.splice(index, 1)
      db.pages.splice(target, 0, page)
      db.pages.forEach((one, i) => {
        one.order = i
      })
    }

    return { pages: db.pages.map((one) => ({ ...one })) }
  },

  /* ----- 笔记 ----- */

  async notes(itemId) {
    const id = num(itemId, 0)
    const list = db.notes
      .filter((one) => num(one.item_id) === id)
      .sort(bySort)
      .map((one) => ({ ...one }))

    return { notes: list }
  },

  async createNote(data) {
    const raw = data && typeof data === 'object' ? data : {}
    const itemId = num(raw.item_id, 0)

    if (!itemId || !findItem(itemId)) {
      throw fail('这枚磁贴不在了', 'uptab_item_missing')
    }
    const owner = findItem(itemId)
    if (owner.kind !== 'widget' || owner.payload.widget_type !== 'note') throw fail('笔记必须属于笔记组件', 'uptab_bad_note')

    if (db.notes.length >= num(limitsRef.notes, 200)) {
      throw fail('笔记数量已达上限', 'uptab_notes_full')
    }

    const type = raw.type === 'todo' ? 'todo' : 'note'
    const title = textValue(raw.title, 160) || (type === 'todo' ? '新待办' : '新笔记')
    const sort = Math.max(-1, ...db.notes.filter((one) => num(one.item_id) === itemId).map((one) => one.sort_order)) + 1

    const note = {
      ...todoMetadata(raw),
      id: newId('note'),
      item_id: itemId,
      title,
      content: noteContent(raw.content),
      type,
      checked: false,
      sort_order: sort,
    }

    db.notes.push(note)

    return { note: { ...note } }
  },

  async updateNote(id, data) {
    const note = db.notes.find((one) => num(one.id) === num(id))

    if (!note) {
      throw fail('这条笔记不在了', 'uptab_note_missing')
    }

    const raw = data && typeof data === 'object' ? data : {}

    Object.assign(note, todoMetadata({ ...note, ...raw }))
    if (raw.title !== undefined) note.title = textValue(raw.title, 160)
    if (raw.content !== undefined) note.content = noteContent(raw.content)
    if (raw.type !== undefined) note.type = raw.type === 'todo' ? 'todo' : 'note'
    if (raw.checked !== undefined) note.checked = phpBool(raw.checked)


    return { note: { ...note } }
  },

  async deleteNote(id) {
    const note = db.notes.find((one) => num(one.id) === num(id))

    if (!note) {
      throw fail('这条笔记不在了', 'uptab_note_missing')
    }

    db.notes = db.notes.filter((one) => num(one.id) !== num(note.id))

    return { id: num(note.id) }
  },

  /* ----- 公共只读数据：直接转调服务器（后端已对未登录放开） ----- */

  libraryCategories: (options) => remoteApi.libraryCategories(options),
  librarySites: (params, options) => remoteApi.librarySites(params, options),
  librarySite: (id, options) => remoteApi.librarySite(id, options),
  widgetStats: () => remoteApi.widgetStats(),
  widgetData: (type, params) => remoteApi.widgetData(type, params),
  hotSources: () => remoteApi.hotSources(),
  wallpapers: () => remoteApi.wallpapers(),

  /* ----- 游客用不了的：降级而不是报错 ----- */

  async uploadMedia() {
    throw fail('游客模式不能上传图片，先复制成图片地址用吧')
  },

  async libraryFetch() {
    throw fail('游客模式不能自动抓取网站信息')
  },


}

const bulkApi = createLocalBulk(() => db, (value) => { db = value }, () => limitsRef, validateImport)
Object.assign(localApi, bulkApi)
localApi.syncStatus = async () => ({ revision: db.revision })

localApi.backupData = async () => {
  const data = await exportGuestData()
  return { ...data, schema: 2, settings: { ...db.settings }, scope: 'full', assets: [], missing: ['外部图标和站点图库未打包'] }
}
localApi.restoreBackup = async (request) => {
  if (request.data?.schema !== 2 || !request.data.settings || !Array.isArray(request.data.assets)) throw fail('完整备份格式无效')
  return bulkApi.execute(request, async () => {
    const data = { ...request.data, schema: 1 }
    const plan = buildImportPlan(db, { data, mode: 'replace', duplicate_policy: 'keep' }, { ...limitsRef, import: limitsRef.items }, (d) => validateImport(d, true))
    await bulkApi.createSnapshot('full')
    db = plan.db; db.settings = mergeSettings(request.data.settings)
    return { settings: db.settings }
  })
}
const userlibApi = createLocalUserlib(() => db, newId, () => limitsRef)
Object.assign(localApi, userlibApi)
localApi.submitUserlib = (data) => userlibApi.updateUserlib(0, data)

// 所有本地写操作串行提交。Promise 只在 localStorage 成功后完成，失败回退整份内存。
for (const name of [
  'restoreBackup', 'commitData', 'migrateData', 'restoreSnapshot',
  'submitUserlib', 'updateUserlib', 'deleteUserlib', 'saveUserlibCategory', 'deleteUserlibCategory',
  'saveSettings', 'importData', 'createItem', 'updateItem', 'deleteItem', 'restoreItems',
  'moveItem', 'layoutItems', 'placeItem', 'createFolder', 'dissolveFolder',
  'createPage', 'updatePage', 'deletePage', 'movePage', 'createNote', 'updateNote', 'deleteNote',
]) {
  const mutate = localApi[name]
  localApi[name] = (...args) => {
    const pending = writeQueue.then(async () => {
      const previous = JSON.parse(JSON.stringify(db))
      try {
        const result = await mutate(...args)
        if (JSON.stringify(db) !== JSON.stringify(previous)) { db.revision = num(previous.revision) + (localFingerprint(db) !== localFingerprint(previous) ? 1 : 0); persist() }
        return JSON.parse(JSON.stringify(result))
      } catch (error) {
        db = previous
        throw error
      }
    })
    writeQueue = pending.catch(() => {})
    return pending
  }
}

function serializeDesktop(source) {
    const pageIndex = new Map()
    const pages = source.pages
      .slice()
      .sort((a, b) => a.order - b.order || a.id - b.id)
      .map((one, i) => {
        pageIndex.set(num(one.id), i)

        return { title: one.title, icon: one.icon, sort_order: i }
      })

    const ordered = source.items
      .slice()
      .sort(
        (a, b) =>
          Math.abs(num(a.page_id)) - Math.abs(num(b.page_id)) ||
          (a.zone === b.zone ? 0 : a.zone === 'dock' ? -1 : 1) ||
          Math.abs(num(a.parent_id)) - Math.abs(num(b.parent_id)) ||
          a.sort_order - b.sort_order ||
          Math.abs(a.id) - Math.abs(b.id)
      )

    const itemIndex = new Map()
    const items = ordered.map((one, i) => {
      itemIndex.set(num(one.id), i)

      return {
        page_index: pageIndex.has(num(one.page_id)) ? pageIndex.get(num(one.page_id)) : 0,
        parent_index: -1,
        parent_raw: num(one.parent_id),
        zone: one.zone,
        kind: one.kind,
        source: one.source,
        site_id: num(one.site_id),
        title: one.title,
        url: one.url,
        icon: one.icon,
        w: num(one.w, 1),
        h: num(one.h, 1),
        pos_x: num(one.pos_x, -1),
        pos_y: num(one.pos_y, -1),
        sort_order: num(one.sort_order),
        payload: { ...one.payload },
      }
    })

    items.forEach((one) => {
      const parent = num(one.parent_raw)
      delete one.parent_raw

      if (parent && itemIndex.has(parent)) {
        one.parent_index = itemIndex.get(parent)
      }
    })

    const notes = source.notes
      .filter((one) => itemIndex.has(num(one.item_id)))
      .sort((a, b) => Math.abs(num(a.item_id)) - Math.abs(num(b.item_id)) || bySort(a, b))
      .map((one) => ({
        item_index: itemIndex.get(num(one.item_id)),
        title: one.title,
        content: one.content,
        type: one.type,
        ...todoMetadata(one),
        checked: one.checked ? 1 : 0,
        sort_order: num(one.sort_order),
      }))

    return {
      format: 'uptab-nav',
      schema: 1,
      exported_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      pages,
      items,
      notes,
    }
}

export async function exportGuestData() {
  const saved = load()
  if (!saved) return null
  const source = { ...blank(), ...saved, userlib: saved.userlib || [], categories: saved.categories || [] }
  const data = serializeDesktop(source)
  const map = new Map(source.categories.map((cat, i) => [cat.id, i]))
  data.userlib = { categories: source.categories.map((cat) => ({ title: cat.title, parent_index: map.get(cat.parent_id) ?? -1 })), items: source.userlib.map((item) => ({ title: item.title, url: item.url, icon: item.icon, description: item.description, category_index: map.get(item.category_id) ?? -1 })) }
  return data
}

export async function createGuestSnapshot() {
  const saved = load()
  if (!saved) throw new Error('本机游客数据不在了')
  const data = { ...blank(), ...saved, userlib: saved.userlib || [], categories: saved.categories || [] }
  return createLocalBulk(() => data, () => {}, () => limitsRef, validateImport).createSnapshot('desktop,userlib')
}
