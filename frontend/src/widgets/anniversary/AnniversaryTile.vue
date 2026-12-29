<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WidgetFrame from '../WidgetFrame.vue'
import { parseDay, countUpDays, daysToAnniversary, anniversaryYears } from './anniversary.js'

/**
 * 纪念日磁贴。
 *
 * 两种口径共用一块磁贴，由设置里的「模式」决定：
 *   countup     —— 正数第几天（在一起第 128 天）
 *   anniversary —— 倒数到下一个周年（还有 42 天，第 3 周年）
 *
 * 尺寸分三档（沿用你现在这套小尺寸报数字、大尺寸展开的写法）：
 *   1×1          只有一个数字
 *   1×2 / 2×1    名字 + 数字 + 目标日期
 *   2×2 / 2×4    再加一行「第 N 周年 / 共第 N 天」
 *
 * 数据全在本机算，不请求任何接口。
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

/** 跨零点后数字要自己走一步，所以留一个每 30 秒推进的时钟。 */
const now = ref(new Date())
let timer = 0

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 30000)
})

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
  }
})

const mode = computed(() => (config.value.mode === 'anniversary' ? 'anniversary' : 'countup'))

const title = computed(() => config.value.name || (mode.value === 'countup' ? '纪念日' : '倒数纪念日'))

const startDay = computed(() => parseDay(config.value.date))

const fallback = computed(() => ({
  set: false,
  name: title.value,
  main: '—',
  unit: '未设置',
  dateText: '',
  sub: '',
}))

const state = computed(() => {
  const base = startDay.value

  if (!base) {
    return fallback.value
  }

  const dateText = `${base.getMonth() + 1} 月 ${base.getDate()} 日`

  if (mode.value === 'countup') {
    const days = countUpDays(base, now.value)

    // 起始日在未来：还没开始，不报负数
    if (days < 1) {
      return { set: true, name: title.value, main: '—', unit: '还没到', dateText, sub: '起始日在未来' }
    }

    const years = anniversaryYears(base, now.value)

    return {
      set: true,
      name: title.value,
      main: days,
      unit: '天',
      dateText,
      sub: years > 0 ? `已经第 ${years} 年` : '今年开始的',
    }
  }

  const left = daysToAnniversary(base, now.value)
  const years = anniversaryYears(base, now.value)

  if (left === null) {
    return fallback.value
  }

  const nextYear = (years === null ? 0 : years) + (left === 0 ? 0 : 1)

  return {
    set: true,
    name: title.value,
    main: left === 0 ? '今天' : left,
    unit: left === 0 ? '就是今天' : '天',
    dateText,
    sub: nextYear > 0 ? `第 ${nextYear} 周年` : '第 1 周年',
  }
})
</script>

<template>
  <WidgetFrame
    :tile="tile"
    :label-hidden="labelHidden"
    :selecting="selecting"
    :selected="selected"
    :preview="preview"
  >
    <!-- 1×1：只有一个数字 -->
    <span v-if="!expanded && !wide" class="an is-tiny">
      <span class="an__num">{{ state.main }}</span>
      <span class="an__unit">{{ state.unit }}</span>
    </span>

    <!-- 1×2 / 2×1：名字 + 数字 + 目标日期 -->
    <span v-else-if="!expanded" class="an is-line" :class="{ 'is-tall': !wide }">
      <span class="an__name">{{ state.name }}</span>
      <span class="an__big">
        {{ state.main }}
        <small v-if="state.set && mode === 'countup'">天</small>
      </span>
      <span class="an__date">{{ state.dateText || state.unit }}</span>
    </span>

    <!-- 2×2 / 2×4：再加一行归属信息 -->
    <span v-else class="an is-full">
      <span class="an__head">
        <span class="an__name">{{ state.name }}</span>
        <span class="an__date">{{ state.dateText }}</span>
      </span>

      <span class="an__mid">
        <span class="an__big">
          {{ state.main }}
          <small v-if="state.set && mode === 'countup'">天</small>
        </span>
        <span v-if="!state.set" class="an__hint">{{ state.unit }}</span>
      </span>

      <span class="an__foot">{{ state.sub }}</span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  /* 整块跟着图标大小等比缩放，改外观设置时不用另配一套 */
  .an {
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    background: linear-gradient(150deg, #ffffff 0%, #fff4f6 68%, #ffe6ec 100%);
    color: var(--ut-ink);
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .an__name {
    color: #d2456a;
    font-weight: 600;
  }

  .an__date {
    color: rgba(60, 60, 67, 0.62);
    font-size: 0.82em;
  }

  .an__num,
  .an__big {
    color: var(--ut-ink);
    font-size: 2.5em;
    font-weight: 700;
    letter-spacing: 0.02em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .an__big small {
    margin-left: 0.14em;
    color: #d2456a;
    font-size: 0.4em;
    font-weight: 400;
  }

  .an__unit {
    color: #d2456a;
    font-size: 0.9em;
  }

  /* 1×1 */
  .an.is-tiny {
    align-items: center;
    justify-content: center;
    gap: 0.1em;
  }

  /* 1×2 / 2×1 */
  .an.is-line {
    align-items: center;
    justify-content: center;
    gap: 0.3em;
    padding: 0 0.9em;
  }

  .an.is-line.is-tall {
    gap: 0.45em;
  }

  /* 2×2 / 2×4 */
  .an.is-full {
    padding: 0.75em 0.9em;
    gap: 0.5em;
  }

  .an__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.6em;
  }

  .an__head .an__name {
    font-size: 1.05em;
  }

  .an__mid {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.2em;
    min-height: 0;
  }

  .an__hint {
    color: var(--ut-ink-dim);
    font-size: 0.86em;
  }

  .an__foot {
    padding-top: 0.4em;
    border-top: 1px solid rgba(210, 69, 106, 0.22);
    color: #d2456a;
    font-size: 0.86em;
    text-align: center;
  }
</style>
