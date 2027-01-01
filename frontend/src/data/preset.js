/**
 * 游客模式的起始数据与兜底默认值。
 *
 * 用途有二，都只在游客态生效：
 *   1. 本地一份数据都没有时，铺出第一屏 —— 让人打开就有东西可点，不用面对白板；
 *   2. defaults / limits 的离线兜底 —— 正常从 `GET /uptab/v1/preset` 拿（服务器是
 *      权威源），拿不到时用这里的副本，形状与 `Uptab_Nav_Store::default_settings()`
 *      严格对齐。
 *
 * 维护提醒：往 `default_settings()` 里加设置项时，这里的副本也要跟一份，
 * 否则纯离线打开时那个设置项的默认值是空的。
 */

/** favicon 接口模板，与 class-library.php 的兜底模板同一族（gstatic.cn 国内可达）。 */
export const FAVICON_FALLBACK =
  'https://t1.gstatic.cn/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=%url%'

/** 预设页签与站点。icon 留空，由 localSource 按 favicon 模板拼出来。 */
export const GUEST_PAGES = [
  {
    title: '常用',
    icon: 'home',
    sites: [
      { title: '百度', url: 'https://www.baidu.com' },
      { title: '知乎', url: 'https://www.zhihu.com' },
      { title: '哔哩哔哩', url: 'https://www.bilibili.com' },
      { title: '微博', url: 'https://weibo.com' },
      { title: '淘宝', url: 'https://www.taobao.com' },
      { title: '京东', url: 'https://www.jd.com' },
      { title: '豆瓣', url: 'https://www.douban.com' },
      { title: '小红书', url: 'https://www.xiaohongshu.com' },
    ],
  },
  {
    title: '工具',
    icon: 'bolt',
    sites: [
      { title: 'GitHub', url: 'https://github.com' },
      { title: '掘金', url: 'https://juejin.cn' },
      { title: 'CSDN', url: 'https://www.csdn.net' },
      { title: 'MDN', url: 'https://developer.mozilla.org' },
      { title: '菜鸟教程', url: 'https://www.runoob.com' },
      { title: 'Stack Overflow', url: 'https://stackoverflow.com' },
      { title: 'npm', url: 'https://www.npmjs.com' },
      { title: 'Can I use', url: 'https://caniuse.com' },
    ],
  },
  {
    title: '影音',
    icon: 'star',
    sites: [
      { title: '腾讯视频', url: 'https://v.qq.com' },
      { title: '爱奇艺', url: 'https://www.iqiyi.com' },
      { title: '优酷', url: 'https://www.youku.com' },
      { title: '芒果TV', url: 'https://www.mgtv.com' },
      { title: '网易云音乐', url: 'https://music.163.com' },
      { title: 'QQ音乐', url: 'https://y.qq.com' },
      { title: '央视频', url: 'https://www.yangshipin.cn' },
      { title: '咪咕视频', url: 'https://www.miguvideo.com' },
    ],
  },
]

/**
 * 预设底栏 —— **断网时的兜底副本**。
 *
 * 权威源在 PHP：`Uptab_Nav_Store::guest_dock_preset()`。正常情况下 localSource
 * 从 `uptabConfig.guestDock` 拿（那边连 favicon 都拼好了），拿不到才落回这里。
 * 改预设请改 PHP 那份，然后跟一份到这里，否则纯离线打开时两边不一致。
 */
export const GUEST_DOCK = [
  { title: '百度', url: 'https://www.baidu.com' },
  { title: '知乎', url: 'https://www.zhihu.com' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com' },
  { title: 'GitHub', url: 'https://github.com' },
  { title: '掘金', url: 'https://juejin.cn' },
]

/** 上限兜底，与 `Uptab_Nav_Store::limits()` 的默认值一致。 */
export const GUEST_LIMITS = {
  pages: 12,
  items: 800,
  folders: 80,
  dock: 16,
  notes: 200,
  widgets: 40,
  import: 500,
  userlib: 500,
}

/** 设置默认值兜底，与 `Uptab_Nav_Store::default_settings()` 一致。 */
export const GUEST_DEFAULTS = {
  theme: 'light', minimal: false, wall_favorites: '[]', wall_categories: '{}', search_history: true, search_suggest: false, search_translate: false,
  radius_smooth: true,
  icon_radius: 18,
  icon_size: 64,
  icon_opacity: 100,
  gap_link: false,
  gap_row: 44,
  gap_col: 40,
  auto_wrap: true,
  layout_mode: 'compact',
  label_size: 12,
  label_hidden: false,
  spread_width: 920,
  spread_unit: 'pixel',
  search_gap: 12,
  search_engine: 'bing',
  search_engines: '',
  search_disabled: '[]',
  search_radius: 25,
  search_height: 48,
  search_width: 600,
  search_opacity: 100,
  search_blur: 80,
  search_text: 'dark',
  search_visible: true,
  search_dark_follow: true,
  clock_time: true,
  clock_lunar: false,
  clock_week: true,
  clock_date: true,
  clock_24h: true,
  clock_second: false,
  clock_font: 'default',
  clock_size: 80,
  clock_color: '#24364b',
  hot_override: '{}',
  page_cycle: true,
  menu_hidden: false,
  menu_pos: 'right',
  add_button: true,
  open_new_tab: true,
  remember_scroll: true,
  wallpaper: '',
  wallpaper_dim: 20,
  wallpaper_bright: 100,
  wallpaper_blur: 0,
  wallpaper_dark_dim: false,
  wall_auto_switch: 'never',
  wall_oneclick: false,
  wall_hold_visible: true,

  // 底栏，与 default_settings() 的 dock_* 一组对齐。
  dock_on_page: true,
  dock_home: true,
  dock_on_global: true,
  dock_reserve: false,
  dock_exclude: '',
  dock_hide_below: 768,
  dock_size: 52,
  dock_gap: 10,
  dock_padding: 10,
  dock_radius: 26,
  dock_icon_radius: 14,
  dock_opacity: 44,
  dock_blur: 36,
  dock_tint: 'auto',
  dock_glass: 'liquid',
  dock_pos: 'center',
  dock_bottom: 24,
}
