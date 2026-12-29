import { normalizeUrl } from './url.js'
const copy = (value) => JSON.parse(JSON.stringify(value))
const invalid = (message) => { throw new Error(message) }
/** Pure planner: preview and commit use the same graph and count actual additions. */
export function buildImportPlan(current, request, limits, validate, restoring = false) {
  const data = request.data, valid = validate(data, restoring)
  const mode = request.mode || 'merge', policy = request.duplicate_policy || 'skip'
  if (!['merge', 'replace'].includes(mode) || !['skip', 'keep'].includes(policy)) invalid('导入方式或重复策略无效')
  const targetPage = Number(request.target?.page_id) || 0, targetCategory = Number(request.target?.category_id) || 0
  if (targetPage && !current.pages.some((one) => one.id === targetPage)) invalid('目标页签不在了')
  if (targetCategory && !current.categories.some((one) => one.id === targetCategory)) invalid('目标私有分类不在了')
  if (mode === 'replace' && (targetPage || targetCategory)) invalid('覆盖模式请使用原目录目标')
  const db = copy(current), counts = { pages: 0, items: 0, notes: 0, userlib: 0, categories: 0, skipped: 0 }, mapping = { page_map: {}, item_map: {}, category_map: {}, lib_map: {} }
  const newId = (kind) => { db.seq[kind] = (Number(db.seq[kind]) || 0) - 1; return db.seq[kind] }
  if (mode === 'replace') { db.pages = []; db.items = []; db.notes = []; if (data.userlib) { db.userlib = []; db.categories = [] } }
  valid.pages.forEach((page, i) => {
    let old = targetPage ? db.pages.find((one) => one.id === targetPage) : db.pages.find((one) => one.title === page.title)
    if (!old) { old = { id: newId('page'), title: page.title || `页 ${i + 1}`, icon: page.icon || '', order: db.pages.length }; db.pages.push(old); counts.pages++ }
    mapping.page_map[i] = old.id
  })
  const ordered = valid.items.map((item, i) => ({ item, i })).sort((a, b) => (a.item.kind === 'folder' ? 0 : 1) - (b.item.kind === 'folder' ? 0 : 1))
  const created = new Set()
  for (const { item, i } of ordered) {
    if (item.kind === 'bookmark' && !normalizeUrl(item.url)) invalid('书签网址必须是有效 HTTP/HTTPS 链接')
    const page_id = item.zone === 'dock' ? 0 : mapping.page_map[item.page_index], parent_id = item.parent_index >= 0 ? mapping.item_map[item.parent_index] : 0
    const old = db.items.find((one) => one.zone === item.zone && one.page_id === page_id && one.parent_id === parent_id && one.kind === item.kind && (item.kind === 'folder' ? one.title === item.title : item.kind === 'bookmark' && normalizeUrl(one.url) === normalizeUrl(item.url)))
    if (old && (item.kind === 'folder' || policy === 'skip')) { mapping.item_map[i] = old.id; counts.skipped++; continue }
    const sort_order = Math.max(-1, ...db.items.filter((one) => one.page_id === page_id && one.parent_id === parent_id && one.zone === item.zone).map((one) => one.sort_order)) + 1
    const row = { ...item, id: newId('item'), page_id, parent_id, sort_order, source: 'private', url: item.url ? normalizeUrl(item.url) : '', payload: item.payload || {}, w: item.w || 1, h: item.h || 1, pos_x: item.pos_x ?? -1, pos_y: item.pos_y ?? -1, icon: item.icon || '' }
    delete row.page_index; delete row.parent_index
    db.items.push(row); mapping.item_map[i] = row.id; created.add(i); counts.items++
  }
  valid.notes.forEach((note) => { if (created.has(note.item_index)) { const row = { ...note, id: newId('note'), item_id: mapping.item_map[note.item_index] }; delete row.item_index; db.notes.push(row); counts.notes++ } })
  if (data.userlib) {
    const lib = data.userlib
    if (!Array.isArray(lib.categories) || !Array.isArray(lib.items) || lib.categories.length > 500 || lib.items.length > (limits.import || 500)) invalid('私有库结构或数量无效')
    let targetDepth = 0, ancestor = targetCategory
    while (ancestor) { if (++targetDepth > 20) invalid('目标目录超过 20 层'); const cat = current.categories.find((one) => one.id === ancestor); if (!cat) invalid('目标目录不在了'); ancestor = cat.parent_id }
    lib.categories.forEach((_, i) => { let depth = targetDepth, cursor = i; const seen = new Set(); while (cursor !== -1) { if (!Number.isInteger(cursor) || !lib.categories[cursor] || seen.has(cursor) || ++depth > 20) invalid('目录存在无效引用、循环或连同目标超过 20 层'); seen.add(cursor); cursor = lib.categories[cursor].parent_index } })
    const resolve = (i, seen = new Set()) => {
      if (mapping.category_map[i]) return mapping.category_map[i]
      const cat = lib.categories[i]
      if (!Number.isInteger(i) || !cat || typeof cat.title !== 'string' || !cat.title.trim() || !Number.isInteger(cat.parent_index) || cat.parent_index < -1 || seen.has(i) || seen.size >= 20) invalid('目录存在无效引用、循环或超过 20 层')
      const branch = new Set(seen); branch.add(i)
      const parent_id = cat.parent_index === -1 ? targetCategory : resolve(cat.parent_index, branch)
      let old = db.categories.find((one) => one.parent_id === parent_id && one.title === cat.title)
      if (!old) { old = { title: cat.title, id: newId('category'), parent_id, sort_order: cat.sort_order || 0 }; db.categories.push(old); counts.categories++ }
      return mapping.category_map[i] = old.id
    }
    lib.categories.forEach((_, i) => resolve(i))
    lib.items.forEach((item, i) => {
      if (!item || typeof item.title !== 'string' || !item.title.trim() || !normalizeUrl(item.url) || !Number.isInteger(item.category_index) || item.category_index < -1 || (item.category_index >= 0 && !mapping.category_map[item.category_index])) invalid('私有书签字段或分类引用无效')
      const category_id = item.category_index >= 0 ? mapping.category_map[item.category_index] : targetCategory
      const old = db.userlib.find((one) => one.category_id === category_id && normalizeUrl(one.url) === normalizeUrl(item.url))
      if (old && policy === 'skip') { mapping.lib_map[i] = old.id; counts.skipped++; return }
      const row = { ...item, url: normalizeUrl(item.url), id: newId('userlib'), category_id, sort_order: item.sort_order || 0 }; delete row.category_index; db.userlib.push(row); mapping.lib_map[i] = row.id; counts.userlib++
    })
  }
  const totals = { pages: db.pages.length, items: db.items.length, notes: db.notes.length, userlib: db.userlib.length, categories: db.categories.length, dock: db.items.filter((one) => one.zone === 'dock').length, widgets: db.items.filter((one) => one.kind === 'widget').length, folders: db.items.filter((one) => one.kind === 'folder').length }
  for (const [key, total] of Object.entries(totals)) if (total > (limits[key] || (key === 'categories' ? 500 : Infinity))) invalid(`合并后 ${key} 数量超过上限`)
  return { db, counts, mapping, scope: data.userlib ? 'desktop,userlib' : 'desktop' }
}
