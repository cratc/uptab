import { pinyinText } from './pinyin.js'
export function matches(text, query) {
  const value = (String(text) + ' ' + pinyinText(text)).toLocaleLowerCase(), words = String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return words.length > 0 && words.every((word) => {
    if (value.includes(word)) return true
    let at = 0
    for (const char of value) if (char === word[at]) at++
    return at === word.length
  })
}
export function createBookmarkIndex() {
  const entries = new Map()
  return {
    update(items, dock, pages) {
      const all = [...items, ...dock], ids = new Set()
      for (const item of all) {
        if (item.kind !== 'bookmark') continue
        ids.add(item.id)
        const folder = all.find((one) => one.id === item.parent_id)
        const page = pages.find((one) => one.id === item.page_id)
        const location = item.zone === 'dock' ? 'Dock' : `${page?.title || '页签'}${folder ? ' / ' + folder.title : ''}`
        const previous = entries.get(item.id)
        if (!previous || previous.signature !== JSON.stringify([item, location])) entries.set(item.id, { ...item, key: `desktop:${item.id}`, sourceLabel: '桌面', location, signature: JSON.stringify([item, location]) })
      }
      for (const id of entries.keys()) if (!ids.has(id)) entries.delete(id)
    },
    search(query) { return [...entries.values()].filter((one) => matches(`${one.title} ${one.url}`, query)) },
    clear() { entries.clear() },
  }
}
