<script setup>
import { computed, ref, watch } from 'vue'
import { loadWidgetData, say, widgetDataOf, openLink, hotEnabledSources } from '../../store.js'
import WidgetFrame from '../WidgetFrame.vue'

/**
 * 热榜磁贴。
 *
 * 1×1 只是封面；2×2 与 2×4 才展开「一排来源 tab + 当前这个源的列表」。
 * 顶部那排 tab 就是「设置 → 热榜来源」里开着的那几个，顺序照后台排的来。
 *
 * 每个源各自按自己的 slug 取数、各自缓存（store 的缓存键认 config 里的 source），
 * 所以来回切 tab 不会重复打接口，切过去没数据才拉。
 *
 * 拉不到就显示失败，不假装有内容，也不去猜对方页面长什么样。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
})

/** 市场里的样例，不联网。 */
const SAMPLE = [
  { rank: 1, title: '示例热搜第一条', hot: '412.8 万' },
  { rank: 2, title: '示例热搜第二条', hot: '318.2 万' },
  { rank: 3, title: '示例热搜第三条', hot: '205.6 万' },
  { rank: 4, title: '示例热搜第四条', hot: '98.1 万' },
  { rank: 5, title: '示例热搜第五条', hot: '63.4 万' },
]

const config = computed(() => (props.tile.payload && props.tile.payload.config) || {})

const expanded = computed(
  () => (Number(props.tile.w) || 1) >= 2 && (Number(props.tile.h) || 1) >= 2
)

/** 能切哪些源：设置里开着的那几个。市场预览里给一条假的，撑住样子。 */
const tabs = computed(() =>
  props.preview ? [{ slug: 'demo', title: '热榜' }] : hotEnabledSources.value
)

const activeSlug = ref('')

/**
 * 当前该显示哪个源：优先用磁贴自己记着的那个（老磁贴的 config.source），
 * 它没了或没启用，就落到列表里的第一个。
 */
watch(
  tabs,
  (list) => {
    if (!list.length) {
      activeSlug.value = ''

      return
    }

    if (list.some((one) => String(one.slug) === activeSlug.value)) {
      return
    }

    const wanted = String(config.value.source || '')

    activeSlug.value = list.some((one) => String(one.slug) === wanted)
      ? wanted
      : String(list[0].slug)
  },
  { immediate: true }
)

/** 带 source 的配置。缓存键就是照它算的。 */
const activeConfig = computed(() => ({ ...config.value, source: activeSlug.value }))

const data = computed(() =>
  widgetDataOf({
    ...props.tile,
    payload: { ...(props.tile.payload || {}), config: activeConfig.value },
  })
)

const rows = computed(() => {
  if (props.preview) {
    return SAMPLE
  }

  return (data.value && data.value.items) || []
})

/** 一个来源都没有 —— 和管理员那边没配、用户全关掉，都算这个。 */
const noSource = computed(() => !props.preview && !tabs.value.length)

/** loading / fail / empty / ok，模板按这一个值分叉。 */
const status = computed(() => {
  if (props.preview) {
    return 'ok'
  }

  if (noSource.value) {
    return 'nosource'
  }

  if (!data.value || data.value.loading) {
    return 'loading'
  }

  if (data.value.error && !rows.value.length) {
    return 'fail'
  }

  return rows.value.length ? 'ok' : 'empty'
})

/** 封面不取数：它不显示列表，没必要打接口。 */
watch(
  [expanded, () => props.tile.id, () => activeSlug.value, () => config.value.limit],
  () => {
    if (expanded.value && !props.preview && activeSlug.value) {
      loadWidgetData('hot', activeConfig.value)
    }
  },
  { immediate: true }
)

function refresh() {
  loadWidgetData('hot', activeConfig.value, true)
}

function openRow(row) {
  if (!row.url) {
    say('这条没有链接')

    return
  }

  openLink(row.url)
}
</script>

<template>
  <WidgetFrame
    :tile="tile"
    :label-hidden="labelHidden"
    :selecting="selecting"
    :selected="selected"
    :preview="preview"
  >
    <!-- 封面 -->
    <span v-if="!expanded" class="hot is-cover">
      <svg class="hot__flame" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.5s4.5 3.6 4.5 8.2c0 1.6-.7 2.9-1.8 3.7.4-2.1-.5-4-2.1-5.3.3 1.9-.6 3-1.7 3.9-.9.8-1.6 1.6-1.6 2.9 0 .6.2 1.1.5 1.6a4.6 4.6 0 0 1-2.3-4c0-3.4 2.6-5 3.5-6.6.6-1.1.7-2.6 1-4.4Z"
          fill="currentColor"
        />
      </svg>
    </span>

    <!-- 展开 -->
    <span v-else class="hot is-list">
      <small v-if="data?.updated" style="font-size:10px;padding:4px">更新 {{ data.updated }}{{ data.stale ? ' · 旧结果' : '' }}</small>
      <small v-if="data?.error && rows.length" style="font-size:10px;padding:4px">{{ data.error }} · 保留旧结果</small>
      <!--
        顶部这排 tab 自己横向滚（ut-scroll，同样藏条）。
        .stop 是为了别把点击冒给磁贴，免得顺手打开了别的东西。
      -->
      <span class="hot__bar">
        <span class="hot__tabs ut-scroll">
          <button
            v-for="one in tabs"
            :key="one.slug"
            class="hot__tab"
            :class="{ 'is-on': String(one.slug) === activeSlug }"
            type="button"
            :title="one.title"
            @click.stop="activeSlug = String(one.slug)"
          >
            {{ one.title }}
          </button>
        </span>

        <button
          class="hot__fresh"
          type="button"
          :disabled="status === 'loading' || noSource"
          @click.stop="refresh"
        >
          {{ status === 'loading' ? '拉取中…' : '刷新' }}
        </button>
      </span>

      <span v-if="status === 'nosource'" class="hot__state">
        还没有可用的热榜来源。
        <br>
        去「设置 → 热榜来源」打开一个（列表是管理员在后台配的）。
      </span>

      <span v-else-if="status === 'loading'" class="hot__state">正在拉取…</span>

      <span v-else-if="status === 'fail'" class="hot__state is-fail">{{ data.error }}</span>

      <span v-else-if="status === 'empty'" class="hot__state">
        这次没拿到内容，点右上「刷新」再试。
      </span>

      <span v-else class="hot__list ut-scroll">
        <button
          v-for="row in rows"
          :key="row.rank"
          class="hot__row"
          type="button"
          :title="row.title"
          @click.stop="openRow(row)"
        >
          <span class="hot__rank" :class="`is-top${row.rank <= 3 ? row.rank : 0}`">{{ row.rank }}</span>
          <span class="hot__title">{{ row.title }}</span>
          <span v-if="row.hot" class="hot__heat">{{ row.hot }}</span>
        </button>
      </span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  .hot {
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    background: linear-gradient(150deg, #ffffff 0%, #fff4f2 55%, #ffe9e6 100%);
    color: #7a2a26;
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .hot.is-cover {
    align-items: center;
    justify-content: center;
  }

  .hot__flame {
    width: 46%;
    height: 46%;
    color: #e05a3a;
  }

  .hot__bar {
    display: flex;
    align-items: center;
    gap: 0.4em;
    padding: 0.3em 0.55em;
    background: rgba(122, 42, 38, 0.08);
  }

  /*
   * tab 条。真要挤不下时横向滚 —— 藏条但保留滚动，和桌面那边一个路子，
   * 不然组件里冒出一条横向滚动条很碍眼。
   */
  .hot__tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 0.3em;
    overflow-x: auto;
    overflow-y: hidden;
    padding-bottom: 0.1em;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .hot__tabs::-webkit-scrollbar {
    display: none;
  }

  .hot__tab {
    flex: 0 0 auto;
    padding: 0.22em 0.7em;
    border-radius: 999px;
    color: rgba(122, 42, 38, 0.72);
    font-size: 0.86em;
    line-height: 1.6;
    white-space: nowrap;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .hot__tab:hover {
    background: rgba(178, 58, 46, 0.1);
    color: #7a2a26;
  }

  .hot__tab.is-on {
    background: #fff;
    color: #b23a2e;
    font-weight: 600;
    box-shadow: var(--ut-shadow-sm);
  }

  .hot__fresh {
    flex: 0 0 auto;
    padding: 0.16em 0.6em;
    border-radius: 999px;
    background: rgba(178, 58, 46, 0.1);
    color: #b23a2e;
    font-size: 0.8em;
    line-height: 1.5;
  }

  .hot__fresh:hover {
    background: rgba(178, 58, 46, 0.18);
  }

  .hot__fresh:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .hot__state {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 0.6em 1em;
    color: rgba(122, 42, 38, 0.72);
    font-size: 0.86em;
    line-height: 1.7;
    text-align: center;
  }

  .hot__state.is-fail {
    color: #b23a2e;
  }

  .hot__list {
    flex: 1;
    min-height: 0;
    display: block;
    padding: 0.2em 0 0.3em;
  }

  .hot__row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.5em;
    padding: 0.24em 0.7em;
    color: inherit;
    text-align: left;
  }

  .hot__row:hover {
    background: rgba(178, 58, 46, 0.08);
  }

  .hot__rank {
    flex: 0 0 auto;
    width: 1.35em;
    height: 1.35em;
    display: grid;
    place-items: center;
    border-radius: 0.28em;
    background: rgba(178, 58, 46, 0.12);
    font-size: 0.78em;
    font-weight: 600;
    line-height: 1;
  }

  .hot__rank.is-top1 {
    background: #ffd166;
    color: #7a2a26;
  }

  .hot__rank.is-top2 {
    background: #ffc0a3;
    color: #7a2a26;
  }

  .hot__rank.is-top3 {
    background: #ffab8c;
    color: #7a2a26;
  }

  .hot__title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .hot__heat {
    flex: 0 1 auto;
    overflow: hidden;
    color: rgba(122, 42, 38, 0.55);
    font-size: 0.78em;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
