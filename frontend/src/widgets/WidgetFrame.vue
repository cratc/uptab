<script setup>
import TouchMore from '../menu/TouchMore.vue'
import { computed } from 'vue'
import { openMenu, toggleSelect } from '../store.js'
import { drag, dragStart, consumeClick } from '../drag/useDrag.js'

/**
 * 组件磁贴的外壳。
 *
 * 三个组件共用它：占格、圆角、名称、拖拽、右键、勾选都在这里，
 * 组件自己只管「格子里面画什么」（默认插槽）。
 * 这样加一个新组件时，不用重写一遍拖拽与菜单。
 *
 * preview 为真时是市场里的样例，不拖、不右键、不勾选，也不去取数。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  /* 自由布局下的格坐标 {x, y}；紧凑模式是 null，按流式排。 */
  pos: { type: Object, default: null },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
})

const emit = defineEmits(['open'])

const gridStyle = computed(() => {
  const w = Number(props.tile.w) || 1
  const h = Number(props.tile.h) || 1
  const p = props.pos

  return p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
    ? { gridColumn: `${Number(p.x) + 1} / span ${w}`, gridRow: `${Number(p.y) + 1} / span ${h}` }
    : { gridColumn: `span ${w}`, gridRow: `span ${h}` }
})

const isSource = computed(
  () => !props.preview && drag.active && drag.item && Number(drag.item.id) === Number(props.tile.id)
)

const dropClass = computed(() => {
  if (props.preview) {
    return ''
  }

  const t = drag.target

  if (!drag.active || !t || t.kind !== 'tile' || Number(t.id) !== Number(props.tile.id)) {
    return ''
  }

  return t.mode === 'merge' ? 'is-drop-merge' : `is-drop-${t.mode}`
})

function onDown(event) {
  if (props.preview || props.selecting) {
    return
  }

  dragStart(props.tile, 'grid', event)
}

function onMenu(event) {
  if (props.preview) {
    return
  }

  openMenu('widget', props.tile.id, event.clientX, event.clientY)
}

function open() {
  if (props.preview || consumeClick()) {
    return
  }

  if (props.selecting) {
    toggleSelect(props.tile.id)

    return
  }

  emit('open')
}
</script>

<template>
  <div
    class="wtile"
    :class="[dropClass, { 'is-source': isSource, 'is-selected': selected, 'is-preview': preview }]"
    :style="preview ? null : gridStyle"
    :data-drop-kind="preview ? undefined : 'tile'"
    :data-item-id="preview ? undefined : tile.id"
    :data-item-kind="preview ? undefined : 'widget'"
    :data-page-id="preview ? undefined : tile.page_id"
    role="button"
    :tabindex="preview ? undefined : 0"
    @pointerdown="onDown"
    @contextmenu.stop.prevent="onMenu"
    @click="open"
    @keydown.enter.prevent="open"
  >
    <TouchMore v-if="!preview" type="widget" :id="tile.id" />
    <span class="wtile__face">
      <slot />
    </span>

    <span v-if="!labelHidden && !preview" class="wtile__label">{{ tile.title }}</span>

    <span v-if="selecting" class="wtile__check" :class="{ 'is-on': selected }" aria-hidden="true">
      {{ selected ? '✓' : '' }}
    </span>
  </div>
</template>

<style scoped>
  .wtile {
    position: relative;
    display: flex;
    padding: 0;
    overflow: visible;
    cursor: pointer;
    outline: none;
  }

  .wtile.is-preview {
    cursor: default;
  }

  .wtile__face {
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: var(--ut-icon-radius);
    opacity: var(--ut-icon-opacity);
    box-shadow: var(--ut-shadow-md);
    transition: box-shadow var(--ut-dur) var(--ut-ease), transform var(--ut-dur-fast) var(--ut-ease);
  }

  .wtile:not(.is-preview):hover .wtile__face {
    box-shadow: var(--ut-shadow-lg);
  }

  .wtile:not(.is-preview):active .wtile__face {
    transform: scale(var(--ut-press));
  }

  .wtile:focus-visible .wtile__face {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .wtile__label {
    position: absolute;
    top: calc(100% + 6px);
    left: -6px;
    right: -6px;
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

  /* 拖拽：来源淡出，落点给提示 */
  .wtile.is-source {
    opacity: 0.32;
  }

  .wtile.is-drop-merge .wtile__face {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .wtile.is-drop-before .wtile__face {
    box-shadow: -3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  .wtile.is-drop-after .wtile__face {
    box-shadow: 3px 0 0 0 var(--ut-accent), var(--ut-shadow-md);
  }

  /* 勾选态 */
  .wtile.is-selected .wtile__face {
    box-shadow: 0 0 0 2px var(--ut-accent), var(--ut-shadow-md);
  }

  .wtile__check {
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

  .wtile__check.is-on {
    border-color: transparent;
    background: var(--ut-accent);
    color: #fff;
  }
</style>
