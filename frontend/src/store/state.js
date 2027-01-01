/** 每个 Store 实例拥有一份响应式界面状态；业务模块通过参数共享。 */
import { reactive } from 'vue'

export function createState() {
  return reactive({
    booted: false,
    restorePreview: null, importWizard: null, snapshots: [], snapshotPreview: null,
    recoveredDrafts: [], pendingReviews: [], draftError: '', lastConfirmed: 0, conflict: null, syncState: 'saved', online: true, booting: false,
    revision: 0, bookmarks: null, bookmarksLoading: false,
    error: '',
    user: null,
    version: '',
    pages: [],
    currentPageId: 0,
    items: [],
    dock: [],
    settings: {},
    defaults: {},
    limits: {},
    libraryAvailable: true,
    saving: false,
    saveError: '',
    settingsStatus: 'success',
    authRequired: false,
    settingsOpen: false,
    settingsSection: 'icon',
    openFolderId: 0,

    /* 右键菜单。菜单项按 type 在组件里算，这里只记「在哪、对着谁」。 */
    menu: { open: false, x: 0, y: 0, type: '', id: 0 },

    /* 批量删除的勾选态 */
    selecting: false,
    selected: [],

    /* 删除撤销。只留最近一次，存的是删之前的整行。 */
    lastRemoved: null,

    /* 正在编辑的书签 id，0 表示没开编辑弹窗 */
    editingId: 0,

    /* 「添加分类 / 编辑分类」弹窗。id 为 0 表示这次是新建 */
    pageDialog: { open: false, id: 0, title: '', icon: '' },

    /* 组件：已添加人数、按「类型 + 设置」缓存的运行数据（热榜要往外拿） */
    widgetCounts: {},
    widgetData: {},

    /* 正在改设置的组件磁贴 id，0 表示没开 */
    widgetEditId: 0,

    /* 笔记窗口：开在哪枚磁贴上、当前编辑哪条、编辑还是预览 */
    helpOpen: false, dailyWindow: null,
    noteWindow: { itemId: 0, activeId: 0, mode: 'edit' },

    /* 笔记正文：一枚磁贴一份，磁贴只做入口 */
    notesByItem: {},
    noteDrafts: {},
    noteSaves: {},
    notesLoading: false,

    /* 极光市场 */
    marketOpen: false,
    marketSection: 'site',
    marketPageId: 0,
    categories: [],
    categoriesLoading: false,
    categoriesLoaded: false,
    categoriesRefreshing: false,
    categoriesError: '',
    categoriesUpdatedAt: 0,
    sites: [],
    sitesTotal: 0,
    sitesPage: 0,
    sitesPages: 0,
    sitesLoading: false,
    sitesLoaded: false,
    sitesRefreshing: false,
    sitesError: '',
    sitesUpdatedAt: 0,
    sitesScrollTop: 0,
    libraryVersion: '',
    librarySource: null,
    sitesGroup: { term: 0, search: '' },
    busy: false,
    toast: '',

    /* 壁纸图库：管理员在后台放进去、且启用的那些 */
    wallpapers: [],
    wallpapersLoading: false,

    /* 热榜来源：管理员在后台维护的清单，前端只读。每项带 default_on。 */
    hotSources: [],
    hotSourcesLoading: false,
    accountWallpapers: [], mediaConfigured: false, mediaMessage: '',
    customWallpapers: [],
    customWallpapersReady: false,

    /* 网格一行能放几格。自由布局靠它算落点格序号，由 Grid 量完宽度写回来。 */
    gridCols: 0,

    /* 没能同步的写操作。左下角提示条读它，点击重试按顺序再来一遍。 */
    failures: [],
    retrying: false,
  })
}
