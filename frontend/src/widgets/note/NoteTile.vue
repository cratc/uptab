<script setup>
import { computed, ref, watch } from 'vue'
import { ensureNotes, openNoteWindow, state, toggleNoteChecked } from '../../store.js'
import WidgetFrame from '../WidgetFrame.vue'
import { snippet } from './markdown.js'

/**
 * 笔记磁贴。
 *
 * 小尺寸是封面（黄底渐变 + 一支笔），2×2 与 2×4 才展开列表。
 * 「笔记 / 待办」是这块组件自己的切换，不动页面，默认取组件设置里那一项。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
})

const SAMPLE = [
  { id: -1, title: '我的笔记1', content: '第一行\n第二行', type: 'note', checked: false },
  { id: -2, title: '我的笔记2', content: '', type: 'note', checked: false },
  { id: -3, title: '买牛奶', content: '', type: 'todo', checked: false },
]

const config = computed(() => (props.tile.payload && props.tile.payload.config) || {})

const expanded = computed(
  () => (Number(props.tile.w) || 1) >= 2 && (Number(props.tile.h) || 1) >= 2
)

const view = ref(config.value.view === 'todo' ? 'todo' : 'note')

watch(
  () => config.value.view,
  (next) => {
    view.value = next === 'todo' ? 'todo' : 'note'
  }
)

const notes = computed(() => {
  if (props.preview) {
    return SAMPLE.filter((one) => one.type === view.value && !one.archived)
  }

  return (state.notesByItem[Number(props.tile.id)] || [])
    .filter((one) => one.type === view.value && !one.archived)
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
})

/** 展开态才需要正文；封面只用名字，不去读库。 */
watch(
  [expanded, () => props.tile.id],
  () => {
    if (expanded.value && !props.preview) {
      ensureNotes(props.tile.id)
    }
  },
  { immediate: true }
)

function pick(next) {
  view.value = next
}

/** 不给 note 就是打开这本笔记（落在第一条）；给了就直接定位到那一条。 */
function open(note) {
  if (props.preview) {
    return
  }

  openNoteWindow(props.tile, note && note.id)
}

function tick(note) {
  if (props.preview) {
    return
  }

  toggleNoteChecked(note)
}
</script>

<template>
  <WidgetFrame
    :tile="tile"
    :label-hidden="labelHidden"
    :selecting="selecting"
    :selected="selected"
    :preview="preview"
    @open="open"
  >
    <!-- 封面：黄底渐变 + 一支笔 -->
    <span v-if="!expanded" class="note-cover">
      <svg class="note-cover__pen" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M4 17.5 15.2 6.3a2.6 2.6 0 0 1 3.7 3.7L7.7 21.2 3.5 22l.5-4.5Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <path d="M14 7.5 17.6 11" fill="none" stroke="currentColor" stroke-width="1.6" />
      </svg>
    </span>

    <!-- 展开：棕标题栏 + 笔记/待办切换 + 黄底横线列表 -->
    <span v-else class="note-card">
      <span class="note-card__bar">
        <span class="note-card__name">我的笔记</span>

        <span class="note-card__tabs">
          <button
            type="button"
            class="note-card__tab"
            :class="{ 'is-on': view === 'note' }"
            @click.stop="pick('note')"
          >
            笔记
          </button>
          <button
            type="button"
            class="note-card__tab"
            :class="{ 'is-on': view === 'todo' }"
            @click.stop="pick('todo')"
          >
            待办
          </button>
        </span>
      </span>

      <span class="note-card__list ut-scroll">
        <button
          v-for="note in notes"
          :key="note.id"
          class="note-row"
          :class="{ 'is-done': note.checked }"
          type="button"
          @click.stop="view === 'todo' ? tick(note) : open(note)"
        >
          <span v-if="note.type === 'todo'" class="note-row__box" aria-hidden="true">
            {{ note.checked ? '✓' : '' }}
          </span>

          <span class="note-row__text">
            <span class="note-row__title">{{ note.title }}</span>
            <span v-if="snippet(note.content)" class="note-row__sub">{{ snippet(note.content, 24) }}</span>
          </span>
        </button>

        <span v-if="!notes.length" class="note-row is-empty">
          {{ view === 'todo' ? '还没有待办' : '还没有笔记' }}
        </span>
      </span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  /* 整块的基准字号跟着图标大小走，改外观设置时整块等比缩放 */
  .note-cover,
  .note-card {
    display: flex;
    width: 100%;
    height: 100%;
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .note-cover {
    align-items: center;
    justify-content: center;
    background: linear-gradient(150deg, #fff7dd 0%, #ffeaa6 62%, #f6cd60 100%);
  }

  .note-cover__pen {
    width: 42%;
    height: 42%;
    color: #8a5a2b;
    opacity: 0.9;
  }

  .note-card {
    flex-direction: column;
    background: #fffaf0;
    cursor: pointer;
  }

  .note-card__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5em;
    padding: 0.45em 0.7em;
    background: #8a5a2b;
    color: #fff6e6;
  }

  .note-card__name {
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .note-card__tabs {
    display: inline-flex;
    flex: 0 0 auto;
    padding: 0.14em;
    border-radius: 999px;
    background: rgba(138, 90, 43, 0.28);
  }

  .note-card__tab {
    padding: 0.16em 0.6em;
    border-radius: 999px;
    color: rgba(255, 246, 230, 0.72);
    font-size: 0.82em;
    line-height: 1.5;
  }

  .note-card__tab.is-on {
    background: #fff6e6;
    color: #8a5a2b;
  }

  .note-card__list {
    flex: 1;
    min-height: 0;
    display: block;
    padding: 0.15em 0;
    background:
      repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent calc(1.85em - 1px),
        rgba(138, 90, 43, 0.22) calc(1.85em - 1px),
        rgba(138, 90, 43, 0.22) 1.85em
      ),
      #fffbef;
  }

  .note-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.45em;
    height: 1.85em;
    padding: 0 0.7em;
    color: #5a431f;
    text-align: left;
  }

  .note-row:hover {
    background: rgba(247, 201, 72, 0.22);
  }

  .note-row.is-done .note-row__title {
    color: #a08a62;
    text-decoration: line-through;
  }

  .note-row.is-empty {
    justify-content: center;
    color: #b09a72;
    font-size: 0.86em;
    cursor: default;
  }

  .note-row.is-empty:hover {
    background: none;
  }

  .note-row__box {
    flex: 0 0 auto;
    width: 0.95em;
    height: 0.95em;
    display: grid;
    place-items: center;
    border: 1px solid rgba(138, 90, 43, 0.5);
    border-radius: 0.2em;
    background: #fff;
    color: #8a5a2b;
    font-size: 0.72em;
    line-height: 1;
  }

  .note-row__text {
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 0.5em;
    overflow: hidden;
  }

  .note-row__title {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .note-row__sub {
    flex: 0 1 auto;
    overflow: hidden;
    color: #b09a72;
    font-size: 0.82em;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
