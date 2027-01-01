import { GUEST_DEFAULTS } from '../data/preset.js'
export const SETTINGS_GROUPS = [
  { label: '桌面与外观', sections: [{ id: 'icon', label: '图标设置' }, { id: 'wallpaper', label: '壁纸设置' }, { id: 'dock', label: '底栏设置' }, { id: 'clock', label: '时间设置' }, { id: 'other', label: '其它设置' }] },
  { label: '搜索与组件', sections: [{ id: 'search', label: '搜索框' }, { id: 'engine', label: '搜索引擎' }, { id: 'components', label: '组件设置' }, { id: 'hot', label: '热榜来源' }] },
  { label: '账号与数据', sections: [{ id: 'account', label: '个人中心' }, { id: 'data', label: '数据管理' }, { id: 'help', label: '使用帮助与扩展' }] },
]
export const SECTION_DESCRIPTIONS = {
  icon: '调整图标尺寸、名称与排列，让桌面更顺手。',
  wallpaper: '挑选喜欢的背景，调整亮度与切换方式。',
  dock: '设置底栏的显示范围、尺寸与玻璃质感。',
  clock: '选择时间与日期的显示内容和文字样式。',
  other: '调整主题、极简模式与页面操作习惯。',
  search: '管理搜索体验，调整搜索框的外观与显示。',
  engine: '选择常用搜索引擎，添加自己的搜索入口。',
  components: '管理桌面组件，分别调整每个组件的配置。',
  hot: '选择希望在热榜组件中显示的内容来源。',
  account: '查看登录状态，管理账号与游客数据迁移。',
  data: '导出备份、导入书签，或从恢复点找回数据。',
  help: '了解常用操作，查看浏览器扩展安装说明。',
}
export const SECTIONS = SETTINGS_GROUPS.flatMap(g => g.sections)
export const SECTION_ALIASES = { appearance: 'other', wallpapers: 'wallpaper', import: 'data', widgets: 'components' }
export const resolveSection = id => SECTIONS.some(s => s.id === id) ? id : SECTION_ALIASES[id] || 'icon'
const labels = {
  theme:'主题',minimal:'极简模式',wall_favorites:'壁纸收藏',wall_categories:'壁纸分类',search_history:'保存本地搜索历史',search_suggest:'Bing 在线联想',search_translate:'快捷翻译',
  radius_smooth:'更好的圆角',icon_radius:'图标圆角',icon_size:'图标大小',icon_opacity:'图标不透明度',gap_link:'行列联动',gap_row:'行间距',gap_col:'列间距',auto_wrap:'图标自动换行',layout_mode:'布局模式',label_size:'名称大小',label_hidden:'无字模式',spread_width:'图标分布宽度',spread_unit:'分布宽度单位',search_gap:'与搜索框间隔',
  search_engine:'当前搜索引擎',search_engines:'自定义搜索引擎',search_disabled:'内置引擎开关',search_radius:'框体圆角',search_height:'框体高度',search_width:'框体长度',search_opacity:'搜索框不透明度',search_blur:'搜索框毛玻璃',search_text:'文字颜色',search_visible:'显示搜索框',search_dark_follow:'搜索框跟随深色模式',
  clock_time:'时间显示',clock_lunar:'农历显示',clock_week:'星期显示',clock_date:'日期显示',clock_24h:'24 小时制',clock_second:'精确到秒',clock_font:'时间字体',clock_size:'时间大小',clock_color:'时钟文字颜色',
  hot_override:'热榜来源个人开关',page_cycle:'页面循环滚动',menu_hidden:'隐藏侧边菜单',menu_pos:'页面菜单位置',add_button:'新增图标按钮',open_new_tab:'始终新页面打开',remember_scroll:'记住滚动位置',
  wallpaper:'当前壁纸',wallpaper_dim:'壁纸遮罩',wallpaper_bright:'壁纸亮度',wallpaper_blur:'壁纸模糊',wallpaper_dark_dim:'深色模式自动压暗',wall_auto_switch:'壁纸自动随机切换',wall_oneclick:'一键换壁纸',wall_hold_visible:'前台不自动切换',
  dock_on_page:'书签页显示底栏',dock_home:'首页按钮',dock_on_global:'全站显示底栏',dock_reserve:'页面底部预留高度',dock_exclude:'不显示的页面',dock_hide_below:'窄屏隐藏阈值',dock_size:'底栏图标大小',dock_gap:'底栏图标间距',dock_padding:'内边距',dock_radius:'底栏圆角',dock_icon_radius:'底栏图标圆角',dock_opacity:'背景不透明度',dock_blur:'底栏毛玻璃',dock_tint:'玻璃色调',dock_glass:'玻璃风格',dock_pos:'底栏位置',dock_bottom:'距底边',
}
const iconKeys = ['radius_smooth','icon_radius','icon_size','icon_opacity','gap_link','gap_row','gap_col','auto_wrap','layout_mode','label_size','label_hidden','spread_width','spread_unit','search_gap']
const bounds = { icon_radius:[0,40],icon_size:[40,160],icon_opacity:[10,100],gap_row:[0,90],gap_col:[0,90],label_size:[10,24],spread_width:[1,2000],search_gap:[0,20],search_radius:[0,25],search_height:[38,60],search_width:[400,1200],search_opacity:[0,100],search_blur:[0,100],clock_size:[24,160],wallpaper_dim:[0,80],wallpaper_bright:[0,100],wallpaper_blur:[0,40],dock_hide_below:[320,1920],dock_size:[50,100],dock_gap:[4,28],dock_padding:[4,28],dock_radius:[0,40],dock_icon_radius:[0,26],dock_opacity:[0,100],dock_blur:[0,60],dock_bottom:[4,120] }
const selects = { theme:['light','dark','system'],layout_mode:['compact','free'],spread_unit:['percent','pixel'],search_text:['dark','light'],clock_font:['default','mono','serif','round','aileron','corben','frick','dseg'],menu_pos:['left','right'],wall_auto_switch:['never','load','hour','day'],dock_tint:['auto','white','blue','dark'],dock_glass:['liquid','frost'],dock_pos:['center','left','right'] }
function sectionFor(key) {
  if (iconKeys.includes(key)) return 'icon'
  if (['search_engine','search_engines','search_disabled'].includes(key)) return 'engine'
  if (key.startsWith('search_')) return 'search'
  if (key.startsWith('dock_')) return 'dock'
  if (key.startsWith('clock_')) return 'clock'
  if (key.startsWith('wall')) return 'wallpaper'
  if (key==='hot_override') return 'hot'
  return 'other'
}
export const FIELDS = Object.keys(GUEST_DEFAULTS).map(key => ({ key, label: labels[key] || key, section: sectionFor(key), aliases: [key, ...(key.includes('radius')?['圆角']:[]), ...(key.includes('dock')?['Dock','底栏']:[]), ...(key.startsWith('wall')?['壁纸','背景']:[])], help: key==='wallpaper'?'从内置、站点图库或我的上传中选择；恢复默认背景不会删除图片。':key==='dock_on_global'?'和全站底栏使用同一份设置。':key==='search_suggest' || key==='search_translate'?'需管理员启用服务；联想需要你主动开启。':'修改后即时预览，保存状态显示在面板底部。', type: selects[key]?'select':typeof GUEST_DEFAULTS[key]==='boolean'?'boolean':typeof GUEST_DEFAULTS[key]==='number'?'number':'text', range: bounds[key] || null, options: selects[key] || null, scope:'settings', depends: key==='spread_width'?['spread_unit']:key==='search_suggest' || key==='search_translate'?['searchServices']:[], resettable: !['wallpaper','wall_favorites','wall_categories','search_engines'].includes(key) }))
export const ACTIONS = [
  { key:'login',label:'登录 / 注册 / 退出',section:'account',aliases:['账号','身份'] },
  { key:'migration',label:'游客数据主动迁移',section:'account',aliases:['上传','账号'] },
  { key:'backup',label:'完整备份 / 恢复 ZIP',section:'data',aliases:['导入','导出','图片','备份'] },
  { key:'import',label:'HTML / JSON 合并导入',section:'data',aliases:['浏览器','迁入','收藏','导入'] },
  { key:'snapshots',label:'最近恢复点',section:'data',aliases:['快照','恢复'] },
  { key:'gallery',label:'内置壁纸与我的上传',section:'wallpaper',aliases:['图库','下载','分类','收藏'] },
  { key:'help',label:'使用帮助与键盘快捷键',section:'help',aliases:['教程','帮助','快捷键','预设'] },
  { key:'extension',label:'Chrome / Edge 轻量扩展',section:'help',aliases:['新标签页','收藏','扩展','浏览器'] },
]
export function findSettings(query, entries = [...FIELDS, ...ACTIONS]) {
  const q = query.trim().toLocaleLowerCase(); if (!q) return []
  return entries.filter(f => [f.label,f.key,...f.aliases,SECTIONS.find(s => s.id===f.section)?.label || ''].join(' ').toLocaleLowerCase().includes(q))
}
export const sectionResetKeys = section => FIELDS.filter(f => f.section===section && f.resettable).map(f => f.key)
