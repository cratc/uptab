import board from './fixtures/board.json'

export const copy = (value) => JSON.parse(JSON.stringify(value))

export async function guestBoard() {
  const { localApi } = await import('../src/data/localSource.js')
  const store = await import('../src/store.js')
  await localApi.bootstrap()
  await localApi.importData(copy(board))
  const data = await localApi.bootstrap()
  Object.assign(store.state, data, { currentPageId: data.pages[0].id })
  return { localApi, ...store }
}

export function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

// 比较业务内容与引用关系，忽略两种数据源各自分配的 ID 和导出时间。
export function businessContent(data) {
  return {
    pages: data.pages.map((page) => page.title),
    items: data.items.map((item) => ({
      title: item.title, zone: item.zone, kind: item.kind, sort: item.sort_order,
      page: data.pages[item.page_index]?.title,
      parent: item.parent_index >= 0 ? data.items[item.parent_index]?.title : null,
      url: item.url || '',
    })).sort((a, b) => a.title.localeCompare(b.title)),
    notes: data.notes.map((note) => ({
      item: data.items[note.item_index]?.title, title: note.title, content: note.content,
      type: note.type, checked: !!note.checked, sort: note.sort_order,
    })).sort((a, b) => a.title.localeCompare(b.title)),
  }
}
