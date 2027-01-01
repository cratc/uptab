<script setup>
import TouchMore from '../menu/TouchMore.vue'
import { computed, ref, watch } from 'vue'
import { say, openMenu, toggleSelect, openLink } from '../store.js'
import { drag, dragStart, consumeClick } from '../drag/useDrag.js'

/**
 * 一枚磁贴。块占自己的格，名称在块下方、块外。
 *
 * 图标三种来历：
 *   - 共享库来的：接口回读的 favicon（tile.icon）；
 *   - 自定义图标：上传或抓来的图片（同样是 tile.icon）；
 *   - 文字图标：payload.glyph 与 payload.color。
 * 图片加载失败就退回文字，不留白块。
 *
 * tile.dead 是共享库里那条网址被撤下时后端给的标记：卡片灰掉、点不动，
 * 但不删用户的磁贴，也不去改主题里那篇文章。
 *
 * 阶段 5：删除、加入底栏、改尺寸都收到右键菜单里；勾选态下点击是选中而不是打开。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  mobile: { type: Boolean, default: false },
  /* 自由布局下的格坐标 {x, y}；紧凑模式是 null，按流式排。 */
  pos: { type: Object, default: null },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
})

const iconBroken = ref(false)

const payload = computed(() => props.tile.payload || {})
const isDead = computed(() => !!props.tile.dead)
const spanMin = computed(() => props.mobile ? 1 : Math.min(Number(props.tile.w) || 1, Number(props.tile.h) || 1))

const showImage = computed(() => !!props.tile.icon && !iconBroken.value)

const glyph = computed(() => {
  if (payload.value.glyph) {
    return payload.value.glyph
  }

  return (props.tile.title || '?').slice(0, 1)
})

const hasColor = computed(() => !!payload.value.color)

const blockStyle = computed(() => ({
  background: payload.value.color || '#fff',
  padding: props.mobile ? `min(${Number(payload.value.margin) || 0}px, calc(var(--ut-icon-size) * 0.16))` : `${Number(payload.value.margin) || 0}px`,
}))

const glyphStyle = computed(() => ({
  fontSize: `calc(var(--ut-icon-size) * ${0.36 * spanMin.value})`,
  color: hasColor.value ? '#fff' : 'var(--ut-primary)',
}))

const imgStyle = computed(() => ({
  width: `calc(var(--ut-icon-size) * ${0.56 * spanMin.value})`,
  maxHeight: '72%',
}))

const gridStyle = computed(() => {
  if (props.mobile) return { gridColumn: 'span 1', gridRow: 'span 1' }
  const w = Number(props.tile.w) || 1
  const h = Number(props.tile.h) || 1
  const p = props.pos

  // 自由布局：显式落到 (x, y) 那一格；紧凑：只声明占几格，位置交给网格自动排。
  return p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
    ? { gridColumn: `${Number(p.x) + 1} / span ${w}`, gridRow: `${Number(p.y) + 1} / span ${h}` }
    : { gridColumn: `span ${w}`, gridRow: `span ${h}` }
})

/** 自己是这次拖拽的来源就淡一点；是当前落点就出提示框。 */
const isSource = computed(
  () => drag.active && drag.item && Number(drag.item.id) === Number(props.tile.id)
)

const dropClass = computed(() => {
  const t = drag.target

  if (!drag.active || !t || t.kind !== 'tile' || Number(t.id) !== Number(props.tile.id)) {
    return ''
  }

  return t.mode === 'merge' ? 'is-drop-merge' : `is-drop-${t.mode}`
})

watch(
  () => props.tile.icon,
  () => {
    iconBroken.value = false
  }
)

function open() {
  if (consumeClick()) {
    return
  }

  if (props.selecting) {
    toggleSelect(props.tile.id)

    return
  }

  if (isDead.value) {
    say('这条书签的来源已被撤下')

    return
  }

  const url = props.tile.url

  if (url) {
    openLink(url)
  }
}

function onDown(event) {
  if (props.selecting) {
    return
  }

  dragStart(props.tile, 'grid', event)
}

function onMenu(event) {
  openMenu('bookmark', props.tile.id, event.clientX, event.clientY)
}
</script>

<template>
  <div
    class="tile"
    :class="[
      dropClass,
      { 'is-dead': isDead, 'is-source': isSource, 'is-selecting': selecting, 'is-selected': selected },
    ]"
    :style="gridStyle"
    data-drop-kind="tile"
    :data-item-id="tile.id"
    :data-item-kind="tile.kind || 'bookmark'"
    :data-page-id="tile.page_id"
    :title="isDead ? `${tile.title}（来源已撤下）` : tile.title"
    role="button"
    tabindex="0"
    @pointerdown="onDown"
    @contextmenu.stop.prevent="onMenu"
    @click="open"
    @keydown.enter.prevent="open"
  >
    <TouchMore type="bookmark" :id="tile.id" />
    <span class="tile__block" :style="blockStyle">
      <img
        v-if="showImage"
        class="tile__img"
        :src="tile.icon"
        :style="imgStyle"
        alt=""
        draggable="false"
        @error="iconBroken = true"
      >
      <span v-else class="tile__glyph" :style="glyphStyle">{{ glyph }}</span>
    </span>

    <span v-if="!labelHidden" class="tile__label">{{ tile.title }}</span>

    <span v-if="selecting" class="tile__check" :class="{ 'is-on': selected }" aria-hidden="true">
      {{ selected ? '✓' : '' }}
    </span>
  </div>
</template>

<style scoped>
  .tile {
    position: relative;
    display: flex;
    padding: 0;
    overflow: visible;
    cursor: pointer;
    outline: none;
  }

  .tile:focus-visible .tile__block {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .tile__block {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: var(--ut-icon-radius);
    background: #fff;
    border: 1px solid var(--ut-hairline);
    opacity: var(--ut-icon-opacity);
    box-shadow: var(--ut-shadow-md);
    transition: background var(--ut-dur) var(--ut-ease), box-shadow var(--ut-dur) var(--ut-ease),
      filter var(--ut-dur) var(--ut-ease), transform var(--ut-dur-fast) var(--ut-ease);
  }

  .tile__block::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(145deg, rgba(255, 255, 255, 0.24), transparent 50%);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), inset 0 -1px 0 rgba(0, 0, 0, 0.035);
    pointer-events: none;
  }

  .tile:hover .tile__block {
    box-shadow: var(--ut-shadow-lg);
  }

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .tile:not(.is-source):hover .tile__block { transform: translateY(-4px); }
    .tile:not(.is-source):active .tile__block { transform: translateY(0) scale(var(--ut-press)); }
  }

  .tile:active .tile__block {
    transform: scale(var(--ut-press));
  }

  .tile.is-dead .tile__block {
    filter: grayscale(1);
    opacity: 0.45;
  }

  .tile.is-dead .tile__label {
    color: var(--ut-ink-dim);
    text-decoration: line-through;
  }

  /* 拖拽：来源淡出，落点给提示 */
  .tile.is-source {
    opacity: 0.32;
  }

  .tile.is-drop-merge .tile__block {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
    background: var(--ut-accent-weak);
  }

  .tile.is-drop-before .tile__block {
    box-shadow: -3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  .tile.is-drop-after .tile__block {
    box-shadow: 3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  .tile__img {
    object-fit: contain;
  }

  .tile__glyph {
    font-weight: 600;
    line-height: 1;
    user-select: none;
  }

  .tile__label {
    position: absolute;
    top: calc(100% + 9px);
    left: -6px;
    right: -6px;
    overflow: hidden;
    color: var(--ut-label-ink);
    font-size: var(--ut-label-size);
    font-weight: 500;
    line-height: 1.35;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-shadow: var(--ut-label-shadow);
    pointer-events: none;
  }

  /* 勾选态：点击是选中，不打开；选中的加描边与对勾 */
  .tile.is-selecting {
    cursor: pointer;
  }

  .tile.is-selected .tile__block {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .tile__check {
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

  .tile__check.is-on {
    border-color: transparent;
    background: var(--ut-accent);
    color: #fff;
  }
</style>
