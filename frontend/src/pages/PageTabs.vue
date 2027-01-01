<script setup>
import TouchMore from '../menu/TouchMore.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { state, selectPage, openMenu, openPageDialog } from '../store.js'
import { config as cfg } from '../api.js'
import { drag } from '../drag/useDrag.js'
import { iconForIndex } from '../data/categoryIcons.js'
import IconGlyph from './IconGlyph.vue'

/**
 * 侧栏（竖排分类菜单）。
 *
 * 每项 = 图标在上、名称在下的一个圆角块。图标来自 data/categoryIcons.js 那九个
 * 手画的 SVG；库里 icon 是空串的（升级前建的老页签）按顺序分一个兜底。
 *
 * 新建与改名都走 CategoryDialog 弹窗：「＋」开新建，右键菜单开编辑。
 * 以前那种「就地弹输入框改名」已去掉 —— 这排现在是图标块，塞输入框不好看。
 *
 * 页签照旧是拖拽落点：把磁贴拖到某一页上，就挪到那一页。
 */
const dropPageId = computed(() =>
  drag.active && drag.target && drag.target.kind === 'page' ? Number(drag.target.pageId) : 0
)

/** 「页面菜单位置」：整排页签贴左还是贴右。默认 right，脏值也当右。 */
const menuPos = computed(() => (state.settings.menu_pos === 'left' ? 'left' : 'right'))

/**
 * 游客态：未登录也能直接用，数据全在浏览器里。
 * 给一个登录入口 —— 登录后看的是账号自己的数据，本地这份原样留着，不会带过去。
 */
const isGuest = computed(() => !!cfg.guest)
const loginUrl = cfg.login || ''

/**
 * 「隐藏侧边菜单」实际是**自动隐藏**，不是彻底拿走 ——
 * 平时把整排收起来，鼠标划到屏幕那一侧就滑出来，移开又收回去。
 *
 * 为什么不用「移出屏幕」来做隐藏：移出去之后鼠标就再也碰不到它，
 * 也就永远弹不回来了。所以隐藏做成「透明 + 不接触鼠标」，
 * 另外在屏幕边缘留一条窄感应带（`.tabs__hot`）专门负责把菜单唤出来。
 */
const autoHide = computed(() => !!state.settings.menu_hidden)

const revealed = ref(false)
const tabsEl = ref(null)

watch([() => state.currentPageId, tabsEl], () => {
  if (window.matchMedia('(max-width: 768px)').matches) {
    tabsEl.value?.querySelector('.tabs__item.is-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}, { flush: 'post' })

let hideTimer = 0

/** 鼠标进到页签上、或划到边缘感应带：立刻显示，并取消待执行的收回。 */
function reveal() {
  clearTimeout(hideTimer)
  revealed.value = true
}

/**
 * 鼠标移开：延迟一下再收。
 * 留这个延迟是因为「从感应带挪到菜单上」中间必然有一瞬间既不在感应带上、
 * 也不在菜单上，一点余量都不留的话会一进一出地闪。
 */
function conceal() {
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    // 页签的右键菜单还开着就先不收 —— 菜单是 Teleport 到 body 的，
    // 鼠标挪到菜单上就已经算离开本组件了，这时候把菜单的锚点收掉很怪。
    if (state.menu.open && state.menu.type === 'page') {
      return
    }

    revealed.value = false
  }, 220)
}

// 开关关掉时把状态一并收回去，免得下次再打开时还停在「已显示」
watch(autoHide, (on) => {
  clearTimeout(hideTimer)

  if (!on) {
    revealed.value = false
  }
})

onBeforeUnmount(() => clearTimeout(hideTimer))

/** 这一项画哪个图标。库里存了就用库里的，老数据（空串）按顺序给一个兜底。 */
function iconOf(page, index) {
  return page.icon ? page.icon : iconForIndex(index)
}

function onMenu(page, event) {
  openMenu('page', page.id, event.clientX, event.clientY)
}
</script>

<template>
  <!--
    自动隐藏时的边缘感应带：贴屏幕一侧的一条窄带，只负责把菜单唤出来。
    只在「已收起」时渲染 —— 显示时留着它会把桌面最边上那一溜的点击吃掉。
  -->
  <div
    v-if="autoHide && !revealed"
    class="tabs__hot"
    :class="{ 'is-left': menuPos === 'left' }"
    @mouseenter="reveal"
  />

  <nav
    ref="tabsEl"
    class="tabs"
    aria-label="书签分类"
    :class="{
      'is-left': menuPos === 'left',
      'is-autohide': autoHide,
      'is-revealed': revealed,
    }"
    @mouseenter="reveal"
    @mouseleave="conceal"
  >
    <div
      v-for="(page, index) in state.pages"
      :key="page.id"
      class="tabs__item"
      :class="{ 'is-on': page.id === state.currentPageId, 'is-drop': page.id === dropPageId }"
      data-drop-kind="page"
      :data-page-id="page.id"
      :title="page.title"
      :aria-label="page.title"
      :aria-current="page.id === state.currentPageId ? 'page' : undefined"
      @contextmenu.stop.prevent="onMenu(page, $event)"
    >
      <TouchMore type="page" :id="page.id" />
      <button class="tabs__select" type="button" :aria-label="page.title" :aria-current="page.id === state.currentPageId ? 'page' : undefined" @click="selectPage(page.id)">
        <span class="tabs__icon">
          <IconGlyph :icon="iconOf(page, index)" :size="24" />
        </span>
        <span class="tabs__text">{{ page.title }}</span>
      </button>
    </div>

    <!--
      「添加分类」与「登录」的形状跟上面的分类块走同一套：一样的宽度、圆角、玻璃底、
      图标位在上名称在下。以前这里是小圆钮（38px 圆形），跟上面 64px 的圆角矩形块
      放在一排里差得太明显。
    -->
    <button class="tabs__add" type="button" title="添加分类" aria-label="添加分类" @click="openPageDialog()">
      <span class="tabs__icon">
        <svg
          style="width: 24px; height: 24px"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      <span class="tabs__text">添加</span>
    </button>

    <!-- 游客态：入口是登录。它排在分类末尾，跟着这一排一起自动隐藏，不另占位置。 -->
    <a
      v-if="isGuest && loginUrl"
      class="tabs__signin"
      :href="loginUrl"
      title="登录后使用账号自己的数据"
      aria-label="登录后使用账号自己的数据"
    >
      <span class="tabs__icon">
        <svg
          style="width: 24px; height: 24px"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 12.2a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8Z" />
          <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
        </svg>
      </span>
      <span class="tabs__text">登录</span>
    </a>
  </nav>
</template>

<style scoped>
  .tabs {
    position: fixed;
    top: 50%;
    right: 24px;
    transform: translateY(-50%);
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: center;
    max-height: calc(100dvh - 184px);
    overflow-y: auto;
    padding: 7px;
    border: 1px solid var(--ut-glass-line);
    border-radius: 28px;
    background: var(--ut-glass-sheen), var(--ut-glass-thin);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    scrollbar-width: none;
    z-index: 20;
    /* 自动隐藏的滑入滑出就是靠这两条过渡 */
    transition: opacity var(--ut-dur-slow) var(--ut-ease),
      transform var(--ut-dur-slow) var(--ut-ease);
  }

  /*
   * 自动隐藏（「隐藏侧边菜单」开着）：平时淡出、再往屏幕外挪一点，并且不接触鼠标。
   * transform 里必须带着 -50% —— 垂直居中是靠它撑着的，漏掉整排会掉到屏幕下半截。
   */
  .tabs.is-autohide {
    opacity: 0;
    transform: translate(26px, -50%);
    pointer-events: none;
  }

  .tabs.is-autohide.is-left {
    transform: translate(-26px, -50%);
  }

  /* 划出来之后：正常显示、能点。写在上面两条后面，好把位移覆盖回去。 */
  .tabs.is-autohide.is-revealed {
    opacity: 1;
    transform: translate(0, -50%);
    pointer-events: auto;
  }

  /*
   * 边缘感应带：贴屏幕一侧 14px 宽的一条，专门负责把菜单唤出来。
   * 只在菜单收着的时候渲染；z-index 压在 .tabs 底下，让划出来的页签能照常接点击。
   */
  .tabs__hot {
    position: fixed;
    top: 0;
    bottom: 0;
    right: 0;
    width: 14px;
    z-index: 19;
  }

  .tabs__hot.is-left {
    right: auto;
    left: 0;
  }

  /* 一项 = 一个圆角块：上面圆形图标位，下面名称。宽度固定，整排才齐。 */
  .tabs__item {
    position: relative;
    width: 56px;
    flex-shrink: 0;
    padding: 7px 4px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    border: 1px solid transparent;
    border-radius: var(--ut-radius-lg);
    background: transparent;
    color: var(--ut-ink-dim);
    cursor: pointer;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease),
      border-color var(--ut-dur) var(--ut-ease);
  }

  .tabs__icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .tabs__select {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    width: 100%;
    min-height: 44px;
    padding: 0;
    color: inherit;
    cursor: pointer;
  }

  .tabs__select:focus-visible {
    outline: 2px solid var(--ut-accent);
    outline-offset: 2px;
    border-radius: 8px;
  }

  .tabs__text {
    display: block;
    width: 100%;
    overflow: hidden;
    font-size: 11px;
    font-weight: 500;
    line-height: 1.3;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tabs__item:hover {
    color: var(--ut-ink);
    background: var(--ut-glass);
  }

  .tabs__item:active {
    transform: scale(var(--ut-press));
  }

  .tabs__item:hover .tabs__icon {
    background: var(--ut-fill);
  }

  /*
   * 「页面菜单位置」选左边：整排挪到左侧。
   * 对齐两边都是居中（每个块一样宽，居中最齐整）。
   */
  .tabs.is-left {
    right: auto;
    left: 24px;
  }

  .tabs__item.is-on {
    background: var(--ut-glass-strong);
    border-color: var(--ut-glass-line);
    box-shadow: var(--ut-glass-rim), var(--ut-shadow-sm);
    color: var(--ut-accent);
  }

  .tabs__item.is-on .tabs__icon {
    background: transparent;
  }

  .tabs__item.is-drop {
    border-color: var(--ut-accent);
    background: var(--ut-accent-weak);
    color: var(--ut-ink);
  }

  /*
   * 「添加分类 / 登录」：形状照着上面的分类块来 —— 同为 64px 宽的圆角矩形，
   * 图标位 36px 在上、名称 12px 在下，底色也是同一档玻璃。
   * 这两个以前是 38px 的小圆钮，跟上面一排方块的风格不一致。
   */
  .tabs__add,
  .tabs__signin {
    width: 56px;
    flex-shrink: 0;
    padding: 7px 4px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    border: 1px solid transparent;
    border-radius: var(--ut-radius-lg);
    background: transparent;
    color: var(--ut-ink-dim);
    text-decoration: none;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease),
      border-color var(--ut-dur) var(--ut-ease);
  }

  /* 「添加」是空位，虚线更好认；「登录」是实打实的入口，用实线。 */
  .tabs__signin {
    border-style: solid;
    border-color: transparent;
  }

  .tabs__add:hover,
  .tabs__signin:hover {
    color: var(--ut-accent);
    border-color: var(--ut-accent-line);
    background: var(--ut-accent-weak);
  }

  .tabs__add:hover .tabs__icon,
  .tabs__signin:hover .tabs__icon {
    background: var(--ut-fill);
  }

  .tabs__add:active,
  .tabs__signin:active {
    transform: scale(var(--ut-press));
  }
  @media (max-width: 768px) {
    .tabs,
    .tabs.is-left,
    .tabs.is-autohide,
    .tabs.is-autohide.is-left,
    .tabs.is-autohide.is-revealed {
      left: max(12px, env(safe-area-inset-left));
      right: max(12px, env(safe-area-inset-right));
      top: auto;
      bottom: calc(10px + env(safe-area-inset-bottom));
      transform: none;
      flex-direction: row;
      align-items: stretch;
      justify-content: flex-start;
      gap: 4px;
      padding: 7px;
      overflow-x: auto;
      max-height: 88px;
      border: 1px solid var(--ut-glass-line);
      border-radius: 22px;
      background: var(--ut-glass-sheen), var(--ut-glass);
      backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
      -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
      box-shadow: var(--ut-shadow-glass);
      scrollbar-width: none;
      touch-action: pan-x;
      user-select: none;
      -webkit-user-select: none;
      opacity: 1;
      pointer-events: auto;
    }
    .tabs::-webkit-scrollbar { display: none; }
    .tabs__item,
    .tabs__add,
    .tabs__signin {
      position: relative;
      flex: 1 0 56px;
      min-width: 56px;
      max-width: 76px;
      min-height: 56px;
      padding: 4px;
      gap: 2px;
      border-radius: 14px;
      background: transparent;
      backdrop-filter: none;
      touch-action: manipulation;
    }
    .tabs__icon { width: 30px; height: 30px; }
    .tabs__select { flex: 1; gap: 2px; touch-action: manipulation; }
    .tabs__text { font-size: 11px; }
    .tabs__add,
    .tabs__signin { flex: 0 0 44px; min-width: 44px; justify-content: center; border: 0; }
    .tabs__add .tabs__text,
    .tabs__signin .tabs__text { display: none; }
    .tabs__item :deep(.touch-more) { right: -2px; top: -3px; width: 24px; height: 24px; background: transparent; border: 0; color: inherit; }
    .tabs__hot { display: none; }
    .tabs__item:focus-visible,
    .tabs__add:focus-visible,
    .tabs__signin:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: -2px; }
  }
</style>
