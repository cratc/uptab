<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import WidgetFrame from '../WidgetFrame.vue'
import { poemOfDay, poemAt, POEMS } from './poems.js'

/**
 * 今日诗词磁贴。
 *
 * 默认按当天挑一句（同一天恒定，换天换句）；设置里也能锁定某一句。
 * 尺寸分三档：
 *   1×1          只有诗号（第 N 句）
 *   1×2 / 2×1    诗句（截断）+ 出处
 *   2×2 / 2×4    整句 + 作者 + 朝代出处，字号自适应
 *
 * 全部来自内置数组，不请求接口。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
})

const config = computed(() => (props.tile.payload && props.tile.payload.config) || {})

const expanded = computed(
  () => (Number(props.tile.w) || 1) >= 2 && (Number(props.tile.h) || 1) >= 2
)

const wide = computed(() => (Number(props.tile.w) || 1) >= 2)

const now = ref(new Date())
let timer = 0

// 跨零点要换句，白天不用频繁算
onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 60000)
})

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
  }
})

const poem = computed(() => {
  const pick = config.value.pick

  if (pick === '' || pick === undefined || pick === null) {
    return poemOfDay(now.value)
  }

  return poemAt(pick) || poemOfDay(now.value)
})

/** 诗号，1 起。 */
const number = computed(() => POEMS.indexOf(poem.value) + 1)

/** 小尺寸要截断，长句不能把磁贴撑破。 */
const shortText = computed(() => {
  const text = poem.value ? poem.value.text : ''
  const limit = wide.value ? 18 : 12

  return text.length > limit ? text.slice(0, limit) + '…' : text
})

const source = computed(() =>
  poem.value ? `${poem.value.dynasty} · ${poem.value.author}` : ''
)
</script>

<template>
  <WidgetFrame
    :tile="tile"
    :label-hidden="labelHidden"
    :selecting="selecting"
    :selected="selected"
    :preview="preview"
  >
    <span v-if="!poem" class="po is-tiny">
      <span class="po__num">—</span>
      <span class="po__unit">暂无诗句</span>
    </span>

    <!-- 1×1：诗号 -->
    <span v-else-if="!expanded && !wide" class="po is-tiny">
      <span class="po__num">{{ number }}</span>
      <span class="po__unit">今日诗词</span>
    </span>

    <!-- 1×2 / 2×1：截断句 + 出处 -->
    <span v-else-if="!expanded" class="po is-line" :class="{ 'is-tall': !wide }">
      <span class="po__text">{{ shortText }}</span>
      <span class="po__from">{{ source }}</span>
    </span>

    <!-- 2×2 / 2×4：整句 + 完整出处 -->
    <span v-else class="po is-full">
      <span class="po__mark" aria-hidden="true">「</span>
      <span class="po__full">{{ poem.text }}</span>
      <span class="po__foot">{{ source }} <em>{{ poem.from }}</em></span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  /* 米色宣纸底，跟笔记的暖黄区分：那个偏黄，这个偏白 */
  .po {
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    background: linear-gradient(150deg, #ffffff 0%, #fbf8f1 66%, #f3ece0 100%);
    color: var(--ut-ink);
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .po__text,
  .po__full {
    color: #4a3f2f;
    font-weight: 600;
    line-height: 1.4;
  }

  .po__from,
  .po__foot {
    color: rgba(60, 60, 67, 0.62);
    font-size: 0.78em;
  }

  .po__num {
    color: #a8823c;
    font-size: 2.4em;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .po__unit {
    color: #a8823c;
    font-size: 0.86em;
  }

  /* 1×1 */
  .po.is-tiny {
    align-items: center;
    justify-content: center;
    gap: 0.1em;
  }

  /* 1×2 / 2×1 */
  .po.is-line {
    align-items: center;
    justify-content: center;
    gap: 0.34em;
    padding: 0 0.9em;
    text-align: center;
  }

  .po.is-line .po__text {
    font-size: 1.02em;
  }

  /* 2×2 / 2×4 */
  .po.is-full {
    align-items: center;
    justify-content: center;
    gap: 0.4em;
    padding: 0.9em 1em;
    text-align: center;
  }

  .po__mark {
    color: rgba(168, 130, 60, 0.4);
    font-size: 1.8em;
    line-height: 0.6;
  }

  .po__full {
    max-width: 100%;
    overflow: hidden;
    font-size: 1.12em;
    overflow-wrap: anywhere;
  }

  .po__foot {
    padding-top: 0.4em;
    border-top: 1px solid rgba(168, 130, 60, 0.22);
    text-align: center;
  }

  .po__foot em {
    font-style: normal;
    opacity: 0.8;
  }
</style>
