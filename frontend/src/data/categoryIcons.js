/**
 * 分类（就是页签）的图标表。九宫格 3×3，一共九个。
 *
 * 全是在这里手画的线性 SVG，不引图标库 —— 没有额外请求，外站挂了也不会
 * 变一堆空白方块，颜色还能直接跟 currentColor 走。
 *
 * 一条 = 几条 path 的 d，统一 24×24 画布、描边风格（见 IconGlyph.vue）。
 * 后端只存一个 id（`Store::clean_page_icon()`），**不认识这里有哪几个图标**；
 * 所以这张表随便加图标、改画法，存量数据都不会失效。
 */
export const CATEGORY_ICONS = [
  {
    id: 'home',
    label: '主页',
    paths: [
      'M3.6 10.7 12 4l8.4 6.7',
      'M5.6 9.6V20h12.8V9.6',
      'M9.8 20v-5.2h4.4V20',
    ],
  },
  {
    id: 'folder',
    label: '文件夹',
    paths: [
      'M3.6 8.2a2 2 0 0 1 2-2h3.1l2 2.3h7.3a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2z',
    ],
  },
  {
    id: 'bookmark',
    label: '书签',
    paths: [
      'M6.4 4h11.2a1 1 0 0 1 1 1v15.4l-6.6-4-6.6 4V5a1 1 0 0 1 1-1z',
    ],
  },
  {
    id: 'star',
    label: '星标',
    paths: [
      'M12 4.3l2.5 5 5.6.8-4 3.9.9 5.6-5-2.7-5 2.7.9-5.6-4-3.9 5.6-.8z',
    ],
  },
  {
    id: 'heart',
    label: '心形',
    paths: [
      'M12 20.2 10.7 19C6 14.8 3.2 12.2 3.2 9 3.2 6.4 5.2 4.3 7.8 4.3c1.5 0 2.9.7 4.2 1.9 1.3-1.2 2.7-1.9 4.2-1.9 2.6 0 4.6 2.1 4.6 4.7 0 3.2-2.8 5.8-7.5 10z',
    ],
  },
  {
    id: 'bolt',
    label: '闪电',
    paths: [
      'M13.6 3 5.6 13.4h4.9L10.4 21l8-10.4h-4.9z',
    ],
  },
  {
    id: 'cloud',
    label: '云',
    paths: [
      'M7.5 18.5h9.6a3.9 3.9 0 0 0 .5-7.8 5.6 5.6 0 0 0-10.7-1.6 4 4 0 0 0 .6 9.4z',
    ],
  },
  {
    id: 'grid',
    label: '网格',
    paths: [
      'M4.5 4.5h6v6h-6z',
      'M13.5 4.5h6v6h-6z',
      'M4.5 13.5h6v6h-6z',
      'M13.5 13.5h6v6h-6z',
    ],
  },
  {
    id: 'globe',
    label: '地球',
    paths: [
      'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 1 0 0-16.8',
      'M3.6 12h16.8',
      'M12 3.6c3 3.4 3 13.4 0 16.8',
    ],
  },
]

/** 认不出来的 id（老数据、或以后删了某个图标）用这个顶上，别留一块空白。 */
export const FALLBACK_ICON = 'grid'

const ICON_MAP = new Map(CATEGORY_ICONS.map((one) => [one.id, one]))

export function iconById(id) {
  return ICON_MAP.get(String(id == null ? '' : id)) || null
}

/** 画一个图标要的 path 列表。认不出的 id 退回兜底图标。 */
export function iconPaths(id) {
  const found = iconById(id)

  return found ? found.paths : ICON_MAP.get(FALLBACK_ICON).paths
}

/**
 * 没挑过图标的页签（icon 存的是空串）按顺序分一个，免得整排长得一模一样。
 * 用户一旦在弹窗里挑过，就以库里存的为准。
 */
export function iconForIndex(index) {
  const total = CATEGORY_ICONS.length
  const n = Number(index)

  if (!Number.isFinite(n)) {
    return CATEGORY_ICONS[0].id
  }

  return CATEGORY_ICONS[((n % total) + total) % total].id
}
