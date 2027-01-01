<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { childrenByParent, gridTiles, labelHidden, state, prepareMarket } from '../store.js'
import { widgetOf } from '../widgets/index.js'
import { layoutFree } from './freelayout.js'
import Tile from './Tile.vue'
import FolderTile from '../folder/FolderTile.vue'

/**
 * 网格只认 kind 与尺寸，不认识具体是哪来的书签、哪个组件。
 *
 * 「紧凑」按 sort_order 从左到右、从上到下流式排满；
 * 「自由」按磁贴自己的格坐标摆，中间可以空着 —— 坐标怎么来见 freelayout.js。
 *
 * 文件夹、书签、组件在墙上都是「一枚磁贴」，按 kind 分发：
 * 组件交给 widgets/ 登记处拿来那个组件的磁贴，这里不 import 任何一个具体组件。
 * 网格容器自己是个落点：拖到空白处就排到当前页末尾。
 * 空白处右键由外层 .wall__scroll 接（磁贴上的右键各自 .stop，不会传上去）。
 */
const tipOpen = ref(false)
const wrapEl = ref(null)
const wrapW = ref(0)
const mobileMedia = window.matchMedia('(max-width: 768px)')
const mobile = ref(mobileMedia.matches)

function onMobileChange(event) {
  mobile.value = event.matches
}

let ro = null

const freeMode = computed(() => !mobile.value && state.settings.layout_mode === 'free')

// 自由模式自己管排布，不跟「自动换行」那套横滚混在一起。
const nowrap = computed(() => !mobile.value && !state.settings.auto_wrap && !freeMode.value)

// Preserve wide tiles on narrow screens by fitting their cells inside the available width.
const metrics = computed(() => {
  if (mobile.value) {
    const available = Math.min(wrapW.value || window.innerWidth - 32, 480)
    const gap = Math.min(24, Math.max(12, available * 0.045))
    return { gap, icon: Math.max(1, (available - 3 * gap) / 4) }
  }
  const s = state.settings, icon = Number(s.icon_size) || 81, gap = Number(s.gap_col) || 45
  const narrow = wrapW.value > 0 && wrapW.value < 600
  const spread = Number(s.spread_width) || 81
  const available = s.spread_unit === 'pixel' ? Math.min(spread, wrapW.value) : wrapW.value * spread / 100
  const widest = Math.max(1, ...gridTiles.value.map((tile) => Number(tile.w) || 1))
  const fittedGap = narrow ? Math.min(gap, 12) : gap
  return { gap: fittedGap, icon: narrow ? Math.min(icon, Math.max(16, (available - (widest - 1) * fittedGap) / widest)) : icon }
})

/** 自由布局一行能放几格：由「分布宽度」和图标大小、列间距算出来。 */
const cols = computed(() => {
  if (mobile.value) return 4
  const s = state.settings
  const { icon, gap } = metrics.value
  const raw = Number(s.spread_width)
  const spread = Number.isFinite(raw) && raw > 0 ? raw : 81
  const base = wrapW.value

  if (base <= 0) {
    return 1
  }

  const avail = s.spread_unit === 'pixel' ? Math.min(spread, base) : (base * spread) / 100

  return Math.max(1, Math.floor((avail + gap) / (icon + gap)))
})

/**
 * 每枚磁贴落在哪一格。没坐标的（新加的、还没拖过的）在这里被临时铺到空位，
 * 一旦用户拖过就写进库，之后位置就固定了。
 */
const placement = computed(() => (freeMode.value ? layoutFree(gridTiles.value, cols.value) : new Map()))

const gridStyle = computed(() => {
  const { icon, gap } = metrics.value
  return {
    '--ut-icon-size': `${icon}px`,
    '--ut-gap-col': `${gap}px`,
    ...(mobile.value ? {
      gridTemplateColumns: 'repeat(4, var(--ut-icon-size))',
      '--ut-gap-row': `${Math.max(32, icon * 0.45)}px`,
      '--ut-icon-radius': `${icon * 0.22}px`,
      '--ut-label-size': `${Math.min(13, Math.max(11, icon * 0.18))}px`,
    } : freeMode.value ? { gridTemplateColumns: `repeat(${cols.value}, var(--ut-icon-size))` } : {}),
  }
})

onMounted(() => {
  mobileMedia.addEventListener('change', onMobileChange)
  if (!wrapEl.value) {
    return
  }

  wrapW.value = wrapEl.value.getBoundingClientRect().width
  ro = new ResizeObserver((entries) => {
    wrapW.value = entries[0].contentRect.width
  })
  ro.observe(wrapEl.value)
})

// 自由布局落格要用列数换算格序号，写回 store 给拖拽那边读。
watch(cols, (v) => {
  state.gridCols = v
}, { immediate: true })

onBeforeUnmount(() => {
  mobileMedia.removeEventListener('change', onMobileChange)
  if (ro) {
    ro.disconnect()
  }
})

/** 勾选态下高亮的那些 id。 */
const selectedIds = computed(() => new Set(state.selected.map(Number)))

function kidsOf(folder) {
  return childrenByParent.value.get(Number(folder.id)) || []
}

function posOf(tile) {
  return placement.value.get(Number(tile.id)) || null
}

/** 认不出来的组件（比如组件被下线了）：占位显示，不整页崩。 */
function spanStyle(tile) {
  return {
    gridColumn: `span ${Number(tile.w) || 1}`,
    gridRow: `span ${Number(tile.h) || 1}`,
  }
}

/** 「新增图标按钮」关掉后，网格式的 ＋ 就没了，空页提示得改指右键菜单。 */
const emptyTip = computed(() => mobile.value
  ? state.settings.add_button === false
    ? '这一页还没有书签。点右上角的书签图标，进入书签库添加。'
    : '这一页还没有书签。点「＋」添加网址或小组件。'
  : state.settings.add_button === false
    ? '这一页还没有书签。在桌面空白处右键，选「添加图标」。'
    : '这一页还没有书签。点右边的「＋」，从网站仓库挑，或自己新建一个。'
)
</script>

<template>
  <div ref="wrapEl" class="grid-wrap" :class="{ 'is-nowrap': nowrap, 'is-mobile': mobile }">
    <div
      class="grid"
      :class="{ 'is-free': freeMode }"
      :style="gridStyle"
      data-drop-kind="grid"
      :data-layout="freeMode ? 'free' : 'compact'"
      :data-page-id="state.currentPageId"
    >
      <template v-for="tile in gridTiles" :key="tile.id">
        <FolderTile
          v-if="tile.kind === 'folder'"
          :folder="tile"
          :mobile="mobile"
          :label-hidden="labelHidden"
          :children="kidsOf(tile)"
          :pos="posOf(tile)"
          :selecting="state.selecting"
          :selected="selectedIds.has(Number(tile.id))"
        />
        <component
          v-else-if="tile.kind === 'widget' && widgetOf(tile)"
          :is="widgetOf(tile).component"
          :tile="tile"
          :pos="posOf(tile)"
          :label-hidden="labelHidden"
          :selecting="state.selecting"
          :selected="selectedIds.has(Number(tile.id))"
        />
        <span
          v-else-if="tile.kind === 'widget'"
          class="grid__lost"
          :style="spanStyle(tile)"
          :title="tile.title"
        >
          {{ tile.title || '组件' }}
        </span>
        <Tile
          v-else
          :tile="tile"
          :mobile="mobile"
          :pos="posOf(tile)"
          :label-hidden="labelHidden"
          :selecting="state.selecting"
          :selected="selectedIds.has(Number(tile.id))"
        />
      </template>

      <!-- 「新增图标按钮」关掉就整块不渲染；添加改走桌面空白处右键 -->
      <div
        v-if="state.settings.add_button !== false"
        class="grid__add"
        @mouseenter="tipOpen = true"
        @mouseleave="tipOpen = false"
      >
        <button class="grid__add-block" type="button" aria-label="添加图标" @pointerenter="prepareMarket" @focus="prepareMarket" @click="$emit('open-market', 'site')">＋</button>

        <div v-if="tipOpen" class="grid__add-tip">
          <button type="button" @pointerenter="prepareMarket" @focus="prepareMarket" @click="$emit('open-market', 'site')">添加网址</button>
          <button type="button" @click="$emit('open-market', 'widget')">添加小部件</button>
        </div>
      </div>
    </div>

    <p v-if="!gridTiles.length" class="grid__empty">{{ emptyTip }}</p>
  </div>
</template>

<style scoped>
  /*
   * 这里千万别再挂 .ut-scroll。
   *
   * 磁贴名称是绝对定位、挂在方块下方一点的，本来就溢出网格本身；容器一旦
   * overflow:auto，就会把这丁点溢出当成「内容装不下」，自己长出一条竖滚动条，
   * 位置正好在桌面右边 —— 看着像一条去不掉的进度条。
   * 该滚的是外层 .wall__scroll，不是这一层。
   */
  .grid-wrap {
    flex: 0 0 auto;
    width: 100%;
    /* 「与搜索框间隔」已经算成 px（0–20 档 × 4px） */
    padding-top: var(--ut-search-gap);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, var(--ut-icon-size));
    grid-auto-rows: var(--ut-icon-size);
    gap: var(--ut-gap-row) var(--ut-gap-col);
    justify-content: center;
    width: min(var(--ut-spread-width), 100%);
    margin: 0 auto;
  }

  /*
   * 自由：列数由脚本按「分布宽度」算好内联进来，磁贴各自按格坐标落位。
   * 宽度交给内容，居中 —— 这样最后一行不满时不会被拉出一片空。
   */
  .grid.is-free {
    width: max-content;
    max-width: 100%;
  }

  .grid-wrap.is-mobile {
    padding-top: 24px;
  }

  .is-mobile .grid {
    width: min(100%, 480px);
    grid-auto-flow: row;
  }

  .is-mobile :deep(.tile__label),
  .is-mobile :deep(.folder__label),
  .is-mobile :deep(.wtile__label) {
    left: 0;
    right: 0;
  }

  .is-mobile :deep(.touch-more) {
    width: 24px;
    height: 24px;
    top: -4px;
    right: -4px;
    border-radius: 8px;
    font-size: 18px;
    background: var(--ut-glass-strong);
  }

  @media (hover: none) {
    .grid__add-tip { display: none; }
  }

  /* 自动换行关掉：一行排完，横向滚动。滚动条同样不露出来。 */
  .grid-wrap.is-nowrap {
    overflow-x: auto;
    overflow-y: auto;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .grid-wrap.is-nowrap::-webkit-scrollbar {
    display: none;
  }

  .grid-wrap.is-nowrap .grid {
    grid-template-columns: none;
    grid-auto-flow: column;
    width: max-content;
    margin: 0;
  }

  .grid__add {
    position: relative;
    display: flex;
  }

  .grid__add-block {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    border-radius: var(--ut-icon-radius);
    border: 1px solid var(--ut-glass-line);
    background: var(--ut-glass-sheen), var(--ut-glass-thin);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-glass-rim);
    color: var(--ut-ink-dim);
    font-size: calc(var(--ut-icon-size) * 0.36);
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease),
      background var(--ut-dur) var(--ut-ease);
  }

  .grid__add-block:hover {
    border-color: var(--ut-accent-line);
    background: var(--ut-accent-weak);
    color: var(--ut-accent);
  }

  .grid__add-tip {
    position: absolute;
    top: 50%;
    left: calc(100% + 12px);
    transform: translateY(-50%);
    display: grid;
    gap: 4px;
    min-width: 132px;
    padding: 6px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-lg);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    z-index: 30;
  }

  /*
   * 补上按钮与面板之间那 12px 空隙。
   * 面板挂在 .grid__add 之外 12px，鼠标从按钮挪过来时会先离开 .grid__add，
   * mouseleave 立刻把面板收掉，于是「怎么也点不到」。用一块透明区域把缝填平。
   */
  .grid__add-tip::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: -12px;
    width: 12px;
  }

  .grid__add-tip button {
    padding: 9px 12px;
    border-radius: 9px;
    text-align: left;
    font-size: 13px;
    color: var(--ut-ink-dim);
    white-space: nowrap;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .grid__add-tip button:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .grid__empty {
    margin: 26px 0 0;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: center;
  }

  /* 组件认不出来时的占位，别让整页空掉 */
  .grid__lost {
    display: grid;
    place-items: center;
    overflow: hidden;
    border: 1px dashed var(--ut-line);
    border-radius: var(--ut-icon-radius);
    background: var(--ut-fill-3);
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    text-align: center;
    word-break: break-all;
  }
</style>
