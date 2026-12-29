import { ApiError } from '../api.js'
import { normalizeUrl } from '../transfer/url.js'
const fail = (message, code = 'uptab_userlib_bad', status = 400) => { throw new ApiError(message, status, code, { outcome: 'failed' }) }
const copy = (value) => JSON.parse(JSON.stringify(value))
const text = (value, length = 160) => Array.from(String(value || '').replace(/<[^>]*>/g, '').trim()).slice(0, length).join('')
export function createLocalUserlib(getDb, newId, limits) {
  const row = (id, category = false) => {
    const found = getDb()[category ? 'categories' : 'userlib'].find((one) => one.id === Number(id))
    return found || fail('书签或分类不在了', 'uptab_userlib_missing', 404)
  }
  return {
    async userlib(args = {}) {
      const db = getDb(), q = String(args.search || '').toLowerCase()
      const rows = db.userlib.filter((one) => (args.category_id === undefined || Number(args.category_id) === -1 || one.category_id === Number(args.category_id)) && `${one.title} ${one.url} ${one.description}`.toLowerCase().includes(q)).sort((a, b) => a.sort_order - b.sort_order || b.id - a.id)
      const page = Math.max(1, Number(args.page) || 1), per = Math.max(1, Math.min(100, Number(args.per_page) || 30))
      return copy({ items: rows.slice((page - 1) * per, page * per), categories: db.categories, total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / per)) })
    },
    async userlibItem(id) { return { item: copy(row(id)) } },
    async userlibCategories() { return { categories: copy(getDb().categories) } },
    async submitUserlib(data) { return this.updateUserlib(0, data) },
    async updateUserlib(id, data, keep = false) {
      const db = getDb(), old = id ? row(id) : {}
      if (data.item_id) {
        const item = db.items.find((one) => one.id === Number(data.item_id) && one.kind === 'bookmark')
        if (!item) fail('这枚书签不在了', 'uptab_item_missing', 404)
        data = { ...data, title: item.title, url: item.url, icon: item.icon, description: item.payload?.desc || '' }
      }
      const raw = { ...old, ...data }
      if (['title', 'url', 'icon', 'description'].some((key) => raw[key] !== undefined && typeof raw[key] !== 'string')) fail('书签字段类型无效')
      const title = text(raw.title), url = normalizeUrl(raw.url), category_id = Number(raw.category_id) || 0
      if (!title || !url) fail('名称与 HTTP/HTTPS 网址都要有')
      if (category_id) row(category_id, true)
      if (!id && !keep && db.userlib.some((one) => normalizeUrl(one.url) === url)) fail('这条已经在你的书签库里了', 'uptab_userlib_added')
      if (!id && db.userlib.length >= limits().userlib) fail('书签库已满', 'uptab_userlib_full')
      const item = { ...old, id: id || newId('userlib'), title, url, icon: normalizeUrl(raw.icon || ''), description: text(raw.description, 200), category_id, sort_order: Number(raw.sort_order) || 0 }
      if (id) Object.assign(old, item); else db.userlib.push(item)
      return { item: copy(item) }
    },
    async deleteUserlib(id) { row(id); getDb().userlib = getDb().userlib.filter((one) => one.id !== Number(id)); return { item: { id: Number(id) } } },
    async saveUserlibCategory(id, data) {
      const db = getDb(), old = id ? row(id, true) : {}, raw = { ...old, ...data }
      if (typeof raw.title !== 'string' || !text(raw.title)) fail('分类名称不能为空', 'uptab_category_bad')
      const parent_id = Number(raw.parent_id) || 0, title = text(raw.title)
      let cursor = parent_id, depth = 0
      while (cursor) { if (cursor === Number(id) || ++depth >= 20) fail('分类存在循环或超过 20 层', 'uptab_category_cycle'); cursor = row(cursor, true).parent_id }
      for (const child of db.categories) { const seen = new Set(); let c = child.id, d = 0; while (c) { if (seen.has(c) || ++d > 20) fail('分类超过 20 层', 'uptab_category_cycle'); seen.add(c); c = c === Number(id) ? parent_id : row(c, true).parent_id } }
      if (!id && db.categories.length >= 500) fail('分类最多 500 个', 'uptab_categories_full')
      const item = { id: id || newId('category'), title, parent_id, sort_order: Number(raw.sort_order) || 0 }
      if (id) Object.assign(old, item); else db.categories.push(item)
      return { item: copy(item) }
    },
    async deleteUserlibCategory(id) {
      row(id, true); const db = getDb()
      if (db.categories.some((one) => one.parent_id === Number(id)) || db.userlib.some((one) => one.category_id === Number(id))) fail('请先移动书签和子分类', 'uptab_category_not_empty', 409)
      db.categories = db.categories.filter((one) => one.id !== Number(id)); return { item: { id: Number(id) } }
    },
  }
}
