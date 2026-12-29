import { Parser } from 'htmlparser2'
import { normalizeUrl } from './url.js'
/** Streaming tokens only: no DOM, script execution or resource loading. */
export function parseBookmarkHtml(html, { maxBytes = 5 * 1024 * 1024, maxDepth = 20, maxItems = 500 } = {}) {
  if (typeof html !== 'string' || new TextEncoder().encode(html).length > maxBytes) throw new Error('文件最大 5 MiB')
  if (html.includes('\uFFFD')) throw new Error('文件包含无法解码的字符，请从浏览器重新导出 UTF-8 书签 HTML')
  if (!/NETSCAPE-Bookmark-file-1/i.test(html)) throw new Error('请选择浏览器导出的 Netscape 书签 HTML')
  const categories = [], items = [], stack = []
  let capture = null, pendingCategory = null, ignored = 0, blocked = 0
  const parser = new Parser({
    onopentag(name, attrs) {
      if (['script', 'style'].includes(name)) { blocked++; return }
      if (blocked) return
      if (name === 'h3') capture = { type: 'category', text: '' }
      if (name === 'a') capture = { type: 'item', text: '', url: attrs.href || '' }
      if (name === 'dl') {
        stack.push(pendingCategory === null ? (stack.at(-1) ?? -1) : pendingCategory)
        pendingCategory = null
        if (stack.length > maxDepth + 1) throw new Error(`目录最多 ${maxDepth} 层，文件未导入`)
      }
    },
    ontext(text) { if (capture && !blocked) capture.text += text },
    onclosetag(name) {
      if (['script', 'style'].includes(name)) { blocked = Math.max(0, blocked - 1); return }
      if (blocked) return
      if (capture?.type === 'category' && name === 'h3') {
        const title = capture.text.trim() || '未命名目录'
        pendingCategory = categories.length
        categories.push({ title, parent_index: stack.at(-1) ?? -1 })
        if (categories.length > 500) throw new Error('目录最多 500 个')
        capture = null
      }
      if (capture?.type === 'item' && name === 'a') {
        const url = normalizeUrl(capture.url)
        if (url) items.push({ title: capture.text.trim() || url, url, category_index: stack.at(-1) ?? -1, icon: '', description: '' })
        else ignored++
        if (items.length > maxItems) throw new Error(`书签最多 ${maxItems} 条，文件未导入`)
        capture = null
      }
      if (name === 'dl') stack.pop()
    },
  }, { decodeEntities: true })
  parser.write(html); parser.end()
  if (!items.length) throw new Error('没有有效的 HTTP/HTTPS 书签')
  return { categories, items, ignored }
}
export function htmlToData(parsed, mapping = 'folders') {
  const { categories } = parsed
  function path(index) { const parts = []; while (index >= 0) { parts.unshift(categories[index].title); index = categories[index].parent_index }; return parts.join(' / ') }
  const pages = [{ title: '导入书签', icon: 'folder' }], items = [], folderMap = new Map(), pageMap = new Map()
  for (const item of parsed.items) {
    let page_index = 0, parent_index = -1
    if (item.category_index >= 0 && mapping === 'pages') {
      const label = path(item.category_index)
      if (Array.from(label).length > 40) throw new Error('目录路径超过页签名称 40 字上限，请选择文件夹映射')
      if (!pageMap.has(label)) { pageMap.set(label, pages.length); pages.push({ title: label, icon: 'folder' }) }
      page_index = pageMap.get(label)
    } else if (item.category_index >= 0) {
      const label = path(item.category_index)
      if (Array.from(label).length > 160) throw new Error('目录路径超过文件夹名称 160 字上限，文件未导入')
      if (!folderMap.has(label)) { folderMap.set(label, items.length); items.push({ title: label, kind: 'folder', page_index: 0, parent_index: -1, zone: 'grid' }) }
      parent_index = folderMap.get(label)
    }
    items.push({ title: item.title, url: item.url, icon: item.icon, kind: 'bookmark', zone: 'grid', page_index, parent_index })
  }
  return { format: 'uptab-nav', schema: 1, pages, items, notes: [], userlib: { categories, items: parsed.items } }
}
