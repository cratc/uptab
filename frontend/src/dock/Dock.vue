<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { dockTiles, dockGlassClass, say, openMenu, openLink, state } from '../store.js'
import { drag, dragStart, consumeClick } from '../drag/useDrag.js'

/**
 * 底部 Dock。Dock 里的书签是独立的一张（记录里：加入底栏是复制一张只存在 Dock 的），
 * 尺寸跟卡片区的图标设置不共用，走自己那一组 dock_* 设置。
 *
 * 样式全在 assets/dock.css（书签页与全站共用一份），这里一个 <style> 都不写。
 * 尺寸类变量由 store 的 cssVars 注入到 .wall 上，继承下来；没注入时用 CSS 里的兜底值。
 *
 * 两处开关：
 *   - 设置 → 底栏 → 「书签页显示」，关掉后这根本身不渲染；
 *   - 「屏宽小于 N 隐藏」，用 matchMedia 跟着窗口宽度走（媒体查询不能引用 CSS 变量，
 *     所以判定只能在 JS 里做；全站那一根由 PHP 输出等价的 @media 规则）。
 */
const isDropTarget = computed(() => drag.active && drag.target && drag.target.kind === 'dock')

/** 位置三档，跟设置里的 dock_pos 对应。 */
const posClass = computed(() => {
  const pos = state.settings.dock_pos

  return `is-${['center', 'left', 'right'].includes(pos) ? pos : 'center'}`
})

/** 玻璃风格：liquid 默认带棱与光带，frost 退回普通毛玻璃。 */
const glassClass = computed(() => dockGlassClass(state.settings))
const brokenIcons = ref(new Set())
watch(dockTiles, () => { brokenIcons.value = new Set() }, { deep: true })

/** 窄屏隐藏阈值：320 是下限，取到 320 等于基本不隐藏。 */
const hideBelow = computed(() => {
  const n = Number(state.settings.dock_hide_below)

  return Number.isFinite(n) ? Math.max(320, n) : 768
})

const narrow = ref(false)
let media = null

function onMedia(event) {
  narrow.value = event.matches
}

function watchWidth(px) {
  if (media) {
    media.removeEventListener('change', onMedia)
    media = null
  }

  // 320 是「不隐藏」的意思，没必要挂监听。
  if (typeof window === 'undefined' || !window.matchMedia || px <= 320) {
    narrow.value = false

    return
  }

  media = window.matchMedia(`(max-width: ${px - 1}px)`)
  narrow.value = media.matches
  media.addEventListener('change', onMedia)
}

watch(hideBelow, watchWidth, { immediate: true })

onBeforeUnmount(() => {
  if (media) {
    media.removeEventListener('change', onMedia)
    media = null
  }
})

const visible = computed(() => state.settings.dock_on_page !== false && !narrow.value)

/**
 * 左上角那颗「回站点首页」。
 *
 * 书签页不套主题头尾（见 templates/uptab-nav-page.php 的说明），一进来就没有
 * 回到站点其他页面的路，这颗钮补的就是那条路。地址由 PHP 注入在 uptabConfig.home，
 * 取不到（极端情况）就不渲染，免得点出一片空白。
 *
 * 开关是 dock_home，默认开；它只管书签页这一根，全站那根不加这颗钮。
 */
const homeUrl =
  (typeof window !== 'undefined' && window.uptabConfig && window.uptabConfig.home) || ''

const showHome = computed(() => !!homeUrl && state.settings.dock_home !== false)

function glyphOf(tile) {
  if (tile.payload && tile.payload.glyph) {
    return tile.payload.glyph
  }

  return tile.glyph || (tile.title || '?').slice(0, 1)
}

function onMenu(tile, event) {
  openMenu('dock', tile.id, event.clientX, event.clientY)
}

function open(tile) {
  if (consumeClick()) return
  if (tile.dead) {
    say('这条书签的来源已被撤下')

    return
  }

  if (tile.url) {
    openLink(tile.url)
  }
}
</script>

<template>
  <!-- 外层管「钉在屏幕哪」，内层管「底栏本身长什么样」，跟全站那根同一套结构 -->
  <div v-if="visible" class="uptab-dock-wrap" :class="posClass">
    <div
      class="uptab-dock"
      :class="[glassClass, { 'is-drop': isDropTarget }]"
      data-drop-kind="dock"
    >
      <button
        v-for="tile in dockTiles"
        :key="tile.id"
        class="uptab-dock__item"
        :class="{ 'is-dead': tile.dead }"
        type="button"
        :title="tile.dead ? `${tile.title}（来源已撤下）` : tile.title"
        @click="open(tile)"
        @pointerdown="dragStart(tile, 'dock', $event)"
        @contextmenu.stop.prevent="onMenu(tile, $event)"
      >
        <img v-if="tile.icon && !brokenIcons.has(tile.id)" class="uptab-dock__img" :src="tile.icon" alt="" draggable="false" @error="brokenIcons.add(tile.id)">
        <span v-else class="uptab-dock__glyph" :style="{ color: tile.color || '#0084ff' }">
          {{ glyphOf(tile) }}
        </span>
      </button>
    </div>

    <!-- 左上角回首页，与右侧齿轮镜像；平时透明，鼠标进底栏才淡出 -->
    <a
      v-if="showHome"
      class="uptab-dock__home"
      :href="homeUrl"
      title="回到站点首页"
      aria-label="回到站点首页"
    >
      <svg
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <path d="M9 21v-7h6v7" />
      </svg>
    </a>
  </div>
</template>
