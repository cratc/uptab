<script setup>
import TouchMore from '../menu/TouchMore.vue'
import { computed } from 'vue'
import { drag, dragStart, consumeClick } from '../drag/useDrag.js'
import { openFolder, say, openMenu, toggleSelect, openLink } from '../store.js'

/**
 * 文件夹封面。
 *
 * 外框尺寸同书签，固定不拉长；里面按尺寸铺一张小网格，最后一格留给溢出四宫格。
 * 这张表来自 docs/外观记录.md，别凭感觉改：
 *
 *   w-h（w 是列、h 是行） | 内部网格 | 封面可直接点的 | 封面表示到
 *   1-1                   | 2×2     | 无（整格即入口）| 4
 *   2-1                   | 1 行 3 列| 前 2 个        | 6
 *   1-2                   | 3 行 1 列| 前 2 个        | 6
 *   2-2                   | 3×3     | 前 8 个        | 12
 *   4-2                   | 3 行 6 列| 前 17 个       | 21
 */
const COVER = {
  '1-1': { cols: 2, rows: 2, cells: 4, single: true },
  '2-1': { cols: 3, rows: 1, cells: 3, single: false },
  '1-2': { cols: 1, rows: 3, cells: 3, single: false },
  '2-2': { cols: 3, rows: 3, cells: 9, single: false },
  '4-2': { cols: 6, rows: 3, cells: 18, single: false },
}

const props = defineProps({
  folder: { type: Object, required: true },
  mobile: { type: Boolean, default: false },
  labelHidden: { type: Boolean, default: false },
  children: { type: Array, default: () => [] },
  /* 自由布局下的格坐标 {x, y}；紧凑模式是 null，按流式排。 */
  pos: { type: Object, default: null },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
})

const cfg = computed(
  () =>
    (props.mobile ? COVER['1-1'] : COVER[`${Number(props.folder.w) || 1}-${Number(props.folder.h) || 1}`]) ||
    COVER['1-1']
)

/**
 * 封面格子。
 *
 * 只画真正有书签的格子 —— 不预占位。早先是按尺寸把整张网格铺满，
 * 里面只有两三条书签时，剩下全是空荡荡的浅色空框，看着像还没摆完。
 * 装不下时才把末格让给四宫格。
 */
const cells = computed(() => {
  const kids = props.children || []

  if (cfg.value.single) {
    // 1×1：整格就是入口，最多铺 4 个迷你格，有几个画几个。
    return kids.slice(0, 4).map((tile, i) => ({ key: `s${i}`, mini: true, overflow: false, tile }))
  }

  const direct = cfg.value.cells - 1

  // 装得下：有几个铺几个，不留空位。
  if (kids.length <= direct) {
    return kids.map((tile, i) => ({ key: `d${i}`, mini: false, overflow: false, tile }))
  }

  const list = kids
    .slice(0, direct)
    .map((tile, i) => ({ key: `d${i}`, mini: false, overflow: false, tile }))

  const rest = kids.slice(direct, direct + 4)

  list.push({
    key: 'over',
    mini: false,
    overflow: true,
    tiles: [0, 1, 2, 3].map((i) => rest[i] || null),
  })

  return list
})

/**
 * 封面网格：行列固定按尺寸来，和外观记录表一致。
 *
 * 空位只是不画框，位置照留 —— 第 4 个书签还是落在第 4 格里，
 * 不会因为前面少几条就往前挤或者放大。
 */
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${cfg.value.cols}, 1fr)`,
  gridTemplateRows: `repeat(${cfg.value.rows}, 1fr)`,
}))

const outerStyle = computed(() => {
  if (props.mobile) return { gridColumn: 'span 1', gridRow: 'span 1' }
  const w = Number(props.folder.w) || 1
  const h = Number(props.folder.h) || 1
  const p = props.pos

  return p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
    ? { gridColumn: `${Number(p.x) + 1} / span ${w}`, gridRow: `${Number(p.y) + 1} / span ${h}` }
    : { gridColumn: `span ${w}`, gridRow: `span ${h}` }
})

const dropClass = computed(() => {
  const t = drag.target

  if (!drag.active || !t) {
    return ''
  }

  if (t.kind === 'folder' && Number(t.id) === Number(props.folder.id)) {
    return 'is-drop-into'
  }

  if (t.kind === 'tile' && Number(t.id) === Number(props.folder.id)) {
    return `is-drop-${t.mode}`
  }

  return ''
})

const isSource = computed(
  () => drag.active && drag.item && Number(drag.item.id) === Number(props.folder.id)
)

function glyphOf(tile) {
  if (tile && tile.payload && tile.payload.glyph) {
    return tile.payload.glyph
  }

  return ((tile && tile.title) || '?').slice(0, 1)
}

function onDown(event) {
  if (props.selecting) {
    return
  }

  dragStart(props.folder, 'grid', event)
}

function onMenu(event) {
  openMenu('folder', props.folder.id, event.clientX, event.clientY)
}

function openPanel() {
  if (consumeClick()) {
    return
  }

  if (props.selecting) {
    toggleSelect(props.folder.id)

    return
  }

  openFolder(props.folder.id)
}

function openChild(tile) {
  if (consumeClick() || !tile || props.selecting) {
    return
  }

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
  <div
    class="folder"
    :class="[
      dropClass,
      { 'is-source': isSource, 'is-selecting': selecting, 'is-selected': selected },
    ]"
    :style="outerStyle"
    data-drop-kind="tile"
    :data-item-id="folder.id"
    data-item-kind="folder"
    :data-page-id="folder.page_id"
    role="button"
    tabindex="0"
    :title="folder.title"
    @pointerdown="onDown"
    @contextmenu.stop.prevent="onMenu"
    @click="openPanel"
    @keydown.enter.prevent="openPanel"
  >
    <TouchMore type="folder" :id="folder.id" />
    <span class="folder__cover">
      <span class="folder__grid" :style="gridStyle">
        <template v-for="cell in cells" :key="cell.key">
          <button
            v-if="cell.overflow"
            class="cell is-overflow"
            type="button"
            @click.stop="openPanel"
          >
            <span v-for="(t, k) in cell.tiles" :key="k" class="mini">
              <img v-if="t && t.icon" :src="t.icon" alt="" draggable="false">
              <span v-else-if="t" class="mini__glyph">{{ glyphOf(t) }}</span>
            </span>
          </button>

          <button
            v-else
            class="cell"
            :class="{ 'is-mini': cell.mini, 'is-dead': cell.tile.dead }"
            type="button"
            @click.stop="mobile ? openPanel() : openChild(cell.tile)"
          >
            <img v-if="cell.tile.icon" :src="cell.tile.icon" alt="" draggable="false">
            <span v-else class="cell__glyph">{{ glyphOf(cell.tile) }}</span>
          </button>
        </template>
      </span>
    </span>

    <span v-if="mobile && !labelHidden" class="folder__label">{{ folder.title }}</span>

    <span v-if="selecting" class="folder__check" :class="{ 'is-on': selected }" aria-hidden="true">
      {{ selected ? '✓' : '' }}
    </span>
  </div>
</template>

<style scoped>
  .folder {
    position: relative;
    display: flex;
    outline: none;
  }

  .folder__label {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    overflow: hidden;
    color: var(--ut-label-ink);
    font-size: var(--ut-label-size);
    line-height: 1.35;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-shadow: var(--ut-label-shadow);
    pointer-events: none;
  }

  .folder__cover {
    display: block;
    width: 100%;
    height: 100%;
    padding: 7%;
    overflow: hidden;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-icon-radius);
    /* 封面是浅色磨砂玻璃：底下的壁纸透出来一点，但看不清内容。 */
    background: rgba(255, 255, 255, 0.45);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    opacity: var(--ut-icon-opacity);
    box-shadow: var(--ut-shadow-md), inset 0 1px 0 rgba(255, 255, 255, 0.6);
    cursor: pointer;
    transition: background var(--ut-dur) var(--ut-ease), box-shadow var(--ut-dur) var(--ut-ease),
      transform var(--ut-dur-fast) var(--ut-ease);
  }

  .folder:hover .folder__cover {
    box-shadow: var(--ut-shadow-lg), inset 0 1px 0 rgba(255, 255, 255, 0.6);
  }

  .folder:active .folder__cover {
    transform: scale(var(--ut-press));
  }

  .folder:focus-visible .folder__cover {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .folder__grid {
    display: grid;
    width: 100%;
    height: 100%;
    gap: 6%;
  }

  .cell {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border-radius: 18%;
    /* 里面的格子是有底的瓷片，图标在磨砂玻璃面上才立得住。 */
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
  }

  button.cell {
    transition: background var(--ut-dur) var(--ut-ease), transform var(--ut-dur-fast) var(--ut-ease);
  }

  button.cell:hover {
    background: #fff;
  }

  button.cell:active {
    transform: scale(var(--ut-press));
  }

  button.cell.is-dead {
    filter: grayscale(1);
    opacity: 0.5;
  }

  .cell img {
    width: 62%;
    height: 62%;
    object-fit: contain;
  }

  .cell__glyph {
    font-size: calc(var(--ut-icon-size) * 0.135);
    font-weight: 600;
    color: var(--ut-primary);
    line-height: 1;
  }

  .cell.is-mini .cell__glyph {
    font-size: calc(var(--ut-icon-size) * 0.12);
  }

  /* 末格四宫格：再容 4 个小图标 */
  .cell.is-overflow {
    padding: 6%;
    border-radius: 16%;
    background: rgba(255, 255, 255, 0.92);
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 6%;
  }

  .mini {
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 22%;
    background: rgba(255, 255, 255, 0.96);
  }

  .mini img {
    width: 74%;
    height: 74%;
    object-fit: contain;
  }

  .mini__glyph {
    font-size: calc(var(--ut-icon-size) * 0.086);
    font-weight: 600;
    color: var(--ut-primary);
    line-height: 1;
  }

  /* 拖拽落点 */
  .folder.is-source {
    opacity: 0.32;
  }

  .folder.is-drop-into .folder__cover {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
    background: var(--ut-accent-weak);
  }

  .folder.is-drop-before .folder__cover {
    box-shadow: -3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  .folder.is-drop-after .folder__cover {
    box-shadow: 3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  /* 勾选态 */
  .folder.is-selected .folder__cover {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .folder__check {
    position: absolute;
    top: -8px;
    right: -8px;
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border: 1px solid rgba(0, 0, 0, 0.12);
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.92);
    color: transparent;
    font-size: 12px;
    line-height: 1;
    z-index: 2;
    box-shadow: var(--ut-shadow-sm);
  }

  .folder__check.is-on {
    border-color: transparent;
    background: var(--ut-accent);
    color: #fff;
  }
</style>
