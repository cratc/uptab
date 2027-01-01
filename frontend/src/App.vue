<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import '../../assets/wallpaper.js'
import '../../assets/theme.js'
import {
  boot, cssVars, state, setSetting, openMarket, openSettings, openMenu, goPage, undoLast, noteWindowItem,
  loadWallpapers, loadHotSources, resolveWallpaperUrl, shuffleWallpaper,
  saveScrollTop, restoreScrollTop,
} from './store.js'
import { drag } from './drag/useDrag.js'
import { widgetWindowOf } from './widgets/index.js'
import ImportPreview from './transfer/ImportPreview.vue'
import CollectIntent from './extension/CollectIntent.vue'
import LibraryIntent from './market/LibraryIntent.vue'
import LibrarySource from './market/LibrarySource.vue'
import Clock from './top/Clock.vue'
import SearchBox from './top/SearchBox.vue'
import Grid from './grid/Grid.vue'
import PageTabs from './pages/PageTabs.vue'
import Dock from './dock/Dock.vue'
import FolderPanel from './folder/FolderPanel.vue'
import SettingsPanel from './settings/SettingsPanel.vue'
import CategoryDialog from './pages/CategoryDialog.vue'
import AuroraMarket from './market/AuroraMarket.vue'
import ContextMenu from './menu/ContextMenu.vue'
import SelectionBar from './selection/SelectionBar.vue'
import UndoBar from './undo/UndoBar.vue'
import SyncBar from './sync/SyncBar.vue'
import ConflictDialog from './sync/ConflictDialog.vue'
import FirstRun from './onboarding/FirstRun.vue'
import ItemEditor from './editor/ItemEditor.vue'
import WidgetSettings from './widgets/WidgetSettings.vue'
import ConfirmDialog from './dialog/ConfirmDialog.vue'

/**
 * 自动随机切换。到点了如果「标签页在前台时不自动切换」开着而且这一页正看着，
 * 就先跳过、等下一轮 —— 免得正看着桌面，图突然被换掉。
 */
const setMinimal = () => setSetting('minimal', !state.settings.minimal)
let autoSwitchTimer = 0

const AUTO_SWITCH_MS = { hour: 60 * 60 * 1000, day: 24 * 60 * 60 * 1000 }

function startAutoSwitch(mode) {
  clearInterval(autoSwitchTimer)
  autoSwitchTimer = 0

  const every = AUTO_SWITCH_MS[mode]

  if (!every) {
    return
  }

  autoSwitchTimer = setInterval(() => {
    if (state.settings.wall_hold_visible !== false && document.visibilityState === 'visible') {
      return
    }

    shuffleWallpaper()
  }, every)
}

onMounted(async () => {
  window.addEventListener('keydown', onKey)

  await boot()
  await loadWallpapers()
  // 热榜来源清单：管理员在后台配的，前端只读。热榜组件顶部的 tab 靠它。
  await loadHotSources()

  // 本地自定义壁纸在 boot 里已经读进来了，这里只补公共图库
  if (state.settings.wall_auto_switch === 'load') {
    shuffleWallpaper()
  }

  startAutoSwitch(state.settings.wall_auto_switch)

  // 刷新回来时回到上次的滚动位置。要等首屏磁贴渲染完，不然容器还没高度。
  await nextTick()

  if (scroller.value) {
    scroller.value.scrollTop = restoreScrollTop()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearInterval(autoSwitchTimer)
  clearTimeout(scrollTimer)
})

watch(() => state.settings.wall_auto_switch, (mode) => startAutoSwitch(mode))

/** 跟手的浮层。它只反映画面，落库的判定在 drag 模块里。 */
const ghost = computed(() => {
  if (!drag.active || !drag.item) {
    return null
  }

  const t = drag.target
  let hint = ''

  if (t) {
    if (t.kind === 'dock') {
      hint = '加入底栏'
    } else if (t.kind === 'page') {
      hint = '移到这一页'
    } else if (t.kind === 'grid') {
      hint = '排到本页末尾'
    } else if (t.kind === 'folder') {
      hint = '装进文件夹'
    } else if (t.mode === 'merge') {
      hint = '松开建文件夹'
    } else {
      hint = '插到这里'
    }
  }

  return {
    image: drag.item.icon || '',
    glyph: (drag.item.payload && drag.item.payload.glyph) || (drag.item.title || '?').slice(0, 1),
    hint,
  }
})

const ghostStyle = computed(() => ({ left: `${drag.x}px`, top: `${drag.y}px` }))

/** 初始化前保持 head 恢复的壁纸，设置就绪后更新同一个独立背景层。 */
const wallpaperAppearance = computed(() => ({
  wallpaper: state.settings.wallpaper,
  wallpaper_dim: state.settings.wallpaper_dim,
  wallpaper_bright: state.settings.wallpaper_bright,
  wallpaper_blur: state.settings.wallpaper_blur,
  theme: state.settings.theme, wallpaper_dark_dim: state.settings.wallpaper_dark_dim, minimal: state.settings.minimal,
}))

watch(
  [() => state.booted, () => state.error, wallpaperAppearance, () => resolveWallpaperUrl(state.settings.wallpaper)],
  ([booted, error, settings, url]) => {
    if (booted && !error) { window.uptabTheme.apply(state.settings); window.uptabWallpaper.apply(settings, url) }
  },
  { immediate: true },
)

/**
 * 打开着的组件窗口（笔记那扇）。要挂哪一个，问 widgets/ 登记处拿，
 * 这里不认识任何具体组件。
 */
const dailyWindow = computed(() => { const w = state.dailyWindow; const tile = w && state.items.find(i => i.id === w.id); return tile ? { component: widgetWindowOf(w.type), tile } : null })
const widgetWindow = computed(() => {
  const item = noteWindowItem.value

  if (!item) {
    return null
  }

  const component = widgetWindowOf((item.payload || {}).widget_type)

  return component ? { component } : null
})

/* ---------- 滚轮翻页：先滚内容，到边界再翻页 ---------- */

const scroller = ref(null)
let wheelLock = 0
let wheelAcc = 0

function onWheel(event) {
  // 面板开着时滚轮归面板，不翻页。
  if (state.marketOpen || state.settingsOpen || state.openFolderId || state.selecting) {
    return
  }

  if (state.pages.length < 2) {
    return
  }

  const el = scroller.value

  if (!el) {
    return
  }

  const canScroll = el.scrollHeight > el.clientHeight + 2
  const atTop = el.scrollTop <= 0
  const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2

  // 还有内容可滚就先滚内容，不抢滚轮。
  if (canScroll && ((event.deltaY < 0 && !atTop) || (event.deltaY > 0 && !atBottom))) {
    return
  }

  /*
   * 鼠标落在某个「自己还能滚」的容器里（热榜组件的列表、文件夹面板的列表……）
   * 就别抢它的滚轮 —— 之前这里会直接 preventDefault 去翻页，结果是组件里的
   * 列表根本滚不动。等那个容器自己滚到头，再交回来翻页。
   *
   * 只看纵向：热榜顶部的 tab 条也是 ut-scroll（横向的），scrollHeight 不会
   * 超过 clientHeight，自然不会被这里截胡。
   */
  const inner = event.target && event.target.closest ? event.target.closest('.ut-scroll') : null

  if (inner && inner !== el && inner.scrollHeight > inner.clientHeight + 2) {
    const innerTop = inner.scrollTop <= 0
    const innerBottom = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 2

    if ((event.deltaY < 0 && !innerTop) || (event.deltaY > 0 && !innerBottom)) {
      return
    }
  }

  event.preventDefault()

  const now = Date.now()

  if (now < wheelLock) {
    return
  }

  wheelAcc += event.deltaY

  if (Math.abs(wheelAcc) < 36) {
    return
  }

  wheelLock = now + 460
  goPage(wheelAcc > 0 ? 1 : -1)
  wheelAcc = 0
}

/* ---------- 刷新记住：滚动位置（开关在「其它设置」） ---------- */

let scrollTimer = 0

/**
 * 滚动位置存浏览器本地，防抖 200ms —— 滚一下写一次 localStorage 太费。
 * 快速切页时这里可能还没落盘，所以下面换页的 watch 里会补记一次。
 */
function onScroll() {
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    if (scroller.value) {
      saveScrollTop(scroller.value.scrollTop)
    }
  }, 200)
}

/**
 * 换页：先把上一页的位置记下来，再把新页放回它自己的位置。
 *
 * 这个回调跑在 DOM 更新之前，此刻 scroller 里装的还是上一页的内容，
 * 所以读到的 scrollTop 就是上一页的 —— 也因此要把 oldId 显式传进去，
 * 不然 store 会照「当前页」存，记到新页头上。
 * 开关关掉时 restoreScrollTop 回 0，等于换页回到顶部。
 */
watch(
  () => state.currentPageId,
  async (id, oldId) => {
    if (oldId && scroller.value) {
      saveScrollTop(scroller.value.scrollTop, oldId)
    }

    clearTimeout(scrollTimer)
    await nextTick()

    if (scroller.value) {
      scroller.value.scrollTop = restoreScrollTop()
    }
  }
)

/* ---------- 快捷键：Ctrl+Z 撤销最近一次删除 ---------- */

function onKey(event) {
  const tag = (event.target && event.target.tagName) || ''

  if (event.ctrlKey && !event.shiftKey && (event.key === 'z' || event.key === 'Z')) {
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      return
    }
    event.preventDefault()
    undoLast()
  }
}

/** 桌面空白处右键。磁贴/页签/Dock 上的右键都 .stop 了，传不到这里。 */
function onBlankMenu(event) {
  openMenu('wall', 0, event.clientX, event.clientY)
}
</script>

<template>
  <div class="wall" :style="cssVars" :inert="state.booting || undefined" :aria-busy="state.booting">
    <p v-if="!state.booted" class="notice">正在载入…</p>
    <p v-else-if="state.error" class="notice is-error">{{ state.error }}</p>

    <template v-else>
      <div
        ref="scroller"
        class="wall__scroll"
        @wheel="onWheel"
        @scroll.passive="onScroll"
        @contextmenu.prevent="onBlankMenu"
      >
        <div class="wall__stack">
          <div class="wall__top">
            <Clock />
            <SearchBox />
          </div>

          <Grid @open-market="openMarket" />
        </div>
      </div>

      <!--
        侧边菜单（竖排页签栏）。「隐藏侧边菜单」是**自动隐藏**，由组件自己管：
        平时收着，鼠标划到屏幕那一侧才滑出来。所以这里不做 v-if。
      -->
      <div class="minimal-control">
        <button class="minimal-control__button" type="button"
          :aria-label="state.settings.minimal ? '退出极简模式' : '进入极简模式'"
          :title="state.settings.minimal ? '退出极简模式' : '进入极简模式'"
          :aria-pressed="!!state.settings.minimal" @click="setMinimal">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="state.settings.minimal" d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5" />
            <path v-else d="M9 4H4v5m16 0V4h-5M4 15v5h5m6 0h5v-5" />
          </svg>
        </button>
      </div>
      <nav class="mobile-tools" aria-label="桌面操作">
        <button type="button" aria-label="我的书签" title="我的书签" @click="openMarket('bookmarks')">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4V5Z" />
          </svg>
        </button>
        <button type="button" aria-label="设置" title="设置" @click="openSettings('icon')">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m9.5 3-.5 2.5-2 .9-2.2-.8-2.5 4.3 1.8 1.7v.8l-1.8 1.7 2.5 4.3 2.2-.8 2 .9.5 2.5h5l.5-2.5 2-.9 2.2.8 2.5-4.3-1.8-1.7v-.8l1.8-1.7-2.5-4.3-2.2.8-2-.9-.5-2.5h-5Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </nav>
      <PageTabs />
      <Dock />

      <!-- 极光市场。入口是桌面「＋」与桌面右键「设置」「壁纸库」等。 -->
      <AuroraMarket />
    </template>

    <SettingsPanel v-if="state.booted && !state.error" />

    <!-- 「添加分类 / 编辑分类」弹窗。侧栏的「＋」和右键菜单都开它。 -->
    <CategoryDialog />

    <FolderPanel />

    <SelectionBar />
    <UndoBar />
    <component v-if="dailyWindow" :is="dailyWindow.component" :tile="dailyWindow.tile" />
    <FirstRun /><ConflictDialog />
    <SyncBar />
    <ItemEditor />

    <!-- 组件自己的窗口（笔记那扇）与设置弹窗，都按组件说明挂 -->
    <component :is="widgetWindow && widgetWindow.component" v-if="widgetWindow" />
    <WidgetSettings />

  <ImportPreview />
  <CollectIntent />
  <LibraryIntent />
  <LibrarySource />
    <ConfirmDialog />

    <!-- 右键菜单。五套上下文，位置与项都在组件里算。 -->
    <ContextMenu />

    <!-- 拖拽浮层。pointer-events: none，不然 elementFromPoint 找不到下面的落点。 -->
    <div v-if="ghost" class="ghost" :style="ghostStyle">
      <span class="ghost__box">
        <img v-if="ghost.image" :src="ghost.image" alt="" draggable="false">
        <span v-else class="ghost__glyph">{{ ghost.glyph }}</span>
      </span>
      <span v-if="ghost.hint" class="ghost__hint">{{ ghost.hint }}</span>
    </div>

    <transition name="toast">
      <p v-if="state.toast" class="toast">{{ state.toast }}</p>
    </transition>
  </div>
</template>

<style scoped>
  /* 桌面保持透明；首屏与运行时背景由 assets/wallpaper.css 统一绘制。 */
  .wall {
    position: fixed;
    inset: 0;
    overflow: hidden;
  }

  .wall__scroll {
    position: absolute;
    inset: 0;
    overflow-x: hidden;
    overflow-y: auto;
    padding: clamp(64px, 12vh, 144px) 28px 140px;
    /* 桌面不该露出滚动条；只藏条，滚动能力照旧（滚轮、触控板、键盘都能滚）。 */
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .wall__scroll::-webkit-scrollbar {
    display: none;
  }

  .wall__stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 100%;
  }

  .wall__top {
    display: grid;
    justify-items: center;
    gap: 30px;
    width: 100%;
    margin-bottom: 16px;
  }

  .notice {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin: 0;
    color: var(--ut-ink-dim);
    font-size: 14px;
  }

  .notice.is-error {
    color: var(--ut-danger);
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 96px;
    transform: translateX(-50%);
    margin: 0;
    padding: 10px 20px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-pill);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    color: var(--ut-ink);
    font-size: 13px;
    box-shadow: var(--ut-shadow-glass);
    z-index: 40;
  }

  /* 拖拽浮层 */
  .ghost {
    position: fixed;
    display: grid;
    justify-items: center;
    gap: 6px;
    transform: translate(-50%, -50%);
    pointer-events: none;
    z-index: 70;
  }

  .ghost__box {
    width: var(--ut-icon-size);
    height: var(--ut-icon-size);
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: var(--ut-icon-radius);
    background: #fff;
    border: 1px solid var(--ut-hairline);
    box-shadow: var(--ut-shadow-md);
    opacity: 0.9;
  }

  .ghost__box img {
    width: 56%;
    height: 56%;
    object-fit: contain;
  }

  .ghost__glyph {
    color: var(--ut-primary);
    font-size: calc(var(--ut-icon-size) * 0.36);
    font-weight: 600;
    line-height: 1;
  }

  .ghost__hint {
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    color: var(--ut-ink);
    font-size: 12px;
    white-space: nowrap;
    box-shadow: var(--ut-shadow-glass);
  }

  .toast-enter-active,
  .toast-leave-active {
    transition: opacity var(--ut-dur-slow) var(--ut-ease),
      transform var(--ut-dur-slow) var(--ut-ease);
  }

  .toast-enter-from,
  .toast-leave-to {
    opacity: 0;
    transform: translateX(-50%) translateY(8px);
  }
  .minimal-control {
    position: fixed;
    top: 8px;
    right: 8px;
    width: 60px;
    height: 60px;
    display: grid;
    place-items: center;
    z-index: 42;
  }
  body.admin-bar .minimal-control { top: 40px; }
  .minimal-control__button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--ut-glass-line);
    border-radius: 14px;
    color: var(--ut-ink);
    background: var(--ut-glass);
    backdrop-filter: blur(12px);
    opacity: 0;
    transition: opacity var(--ut-dur) var(--ut-ease);
  }
  .minimal-control:hover .minimal-control__button,
  .minimal-control__button:focus-visible { opacity: 1; }
  .minimal-control__button:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: 3px; }
  @media (hover: none) { .minimal-control__button { opacity: 1; } }
  @media (max-width: 782px) { body.admin-bar .minimal-control { top: 54px; } }
  .mobile-tools { display: none; }

  @media (min-width: 769px) {
    .mobile-tools {
      display: flex;
      position: fixed;
      top: 22px;
      left: 24px;
      gap: 6px;
      padding: 5px;
      border: 1px solid var(--ut-glass-line);
      border-radius: 999px;
      background: var(--ut-glass-sheen), var(--ut-glass-thin);
      backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
      -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
      box-shadow: var(--ut-shadow-glass);
      z-index: 42;
    }
    .mobile-tools button {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      padding: 0;
      border-radius: 50%;
      color: var(--ut-ink-dim);
      transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
    }
    .mobile-tools button:hover { background: var(--ut-glass); color: var(--ut-ink); }
    .mobile-tools button:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: 2px; }
    body.admin-bar .mobile-tools { top: 54px; }
  }

  @media (max-width: 768px) {
    .mobile-tools {
      display: flex;
      position: fixed;
      right: max(68px, calc(env(safe-area-inset-right) + 68px));
      top: max(16px, env(safe-area-inset-top));
      gap: 8px;
      z-index: 42;
    }
    body.admin-bar .mobile-tools { top: calc(62px + env(safe-area-inset-top)); }
    .mobile-tools button {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--ut-glass-line);
      border-radius: 14px;
      background: var(--ut-glass);
      backdrop-filter: blur(12px);
      color: var(--ut-ink);
    }
    .mobile-tools button:focus-visible {
      outline: 2px solid var(--ut-accent);
      outline-offset: 3px;
    }
    .mobile-tools button:active { transform: scale(var(--ut-press)); }
    .minimal-control {
      top: calc(max(16px, env(safe-area-inset-top)) - 8px);
      right: max(8px, env(safe-area-inset-right));
    }
    body.admin-bar .minimal-control { top: calc(54px + env(safe-area-inset-top)); }
    .minimal-control__button { opacity: 1; }
    .wall__scroll {
      padding: calc(84px + env(safe-area-inset-top)) max(16px, 5vw) calc(112px + env(safe-area-inset-bottom));
      padding-left: max(16px, min(5vw, 28px), env(safe-area-inset-left));
      padding-right: max(16px, min(5vw, 28px), env(safe-area-inset-right));
    }
    .wall__top { gap: 18px; margin-bottom: 0; }
    :deep(.uptab-dock-wrap) { display: none; }
  }
</style>
