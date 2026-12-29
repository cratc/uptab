/**
 * 演示磁贴。
 *
 * 阶段 3 起墙面已经是真实数据（自家 items 表 + 共享库回读），
 * 这里不再被任何组件引用，留着只是给以后写组件时当样例看，
 * 空页现在直接显示引导，不拿这批假书签顶。
 *
 * 字段与 items 表对齐：kind / title / url / icon / w / h，
 * 演示数据多两个便利字段：glyph 文字图标、color 底色。
 * w / h 是列数与行数（记录里写 1×2 指 1 行 2 列，即横条）。
 */

const T = (title, url, glyph, color, w = 1, h = 1) => ({
  id: 'demo-' + title,
  kind: 'bookmark',
  source: 'demo',
  title,
  url,
  icon: '',
  glyph,
  color,
  w,
  h,
})

export const DEMO_TILES = [
  T('百度', 'https://www.baidu.com', '百', '#2b5fff'),
  T('知乎', 'https://www.zhihu.com', '知', '#0084ff'),
  T('哔哩哔哩', 'https://www.bilibili.com', 'B', '#fb7299', 2, 1),
  T('GitHub', 'https://github.com', 'G', '#24292f'),
  T('掘金', 'https://juejin.cn', '掘', '#1e80ff', 1, 2),
  T('少数派', 'https://sspai.com', '少', '#d71a1b'),
  T('淘宝', 'https://www.taobao.com', '淘', '#ff5000'),
  T('网易云音乐', 'https://music.163.com', '云', '#c20c0c', 2, 2),
  T('Figma', 'https://www.figma.com', 'F', '#a259ff'),
  T('Cloudflare', 'https://www.cloudflare.com', 'C', '#f38020', 4, 2),
  T('V2EX', 'https://www.v2ex.com', 'V', '#778087'),
  T('维基百科', 'https://zh.wikipedia.org', 'W', '#54595d'),
]

export const DEMO_DOCK = [
  { id: 'dock-baidu', kind: 'bookmark', title: '百度', url: 'https://www.baidu.com', icon: '', glyph: '百', color: '#2b5fff', w: 1, h: 1 },
  { id: 'dock-zhihu', kind: 'bookmark', title: '知乎', url: 'https://www.zhihu.com', icon: '', glyph: '知', color: '#0084ff', w: 1, h: 1 },
  { id: 'dock-bili', kind: 'bookmark', title: '哔哩哔哩', url: 'https://www.bilibili.com', icon: '', glyph: 'B', color: '#fb7299', w: 1, h: 1 },
  { id: 'dock-github', kind: 'bookmark', title: 'GitHub', url: 'https://github.com', icon: '', glyph: 'G', color: '#24292f', w: 1, h: 1 },
  { id: 'dock-sspai', kind: 'bookmark', title: '少数派', url: 'https://sspai.com', icon: '', glyph: '少', color: '#d71a1b', w: 1, h: 1 },
]

/**
 * 每页给一批，按 pageId 轮转，切页签时看得到差别。
 * 至少留 12 个，保证能看满两行。
 */
export function demoForPage(pageId) {
  const all = DEMO_TILES
  const start = Math.abs(Number(pageId) || 0) % all.length
  return all.slice(start).concat(all.slice(0, start))
}
