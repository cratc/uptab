<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WidgetFrame from '../WidgetFrame.vue'

/**
 * 倒计时磁贴。
 *
 * 目标日期算在内置节日表 / 自定义时间上（见 index.js 的说明）。
 * 1×1 只报天数，1×2 / 2×1 是名字 + 天数，2×2 起展开到天 / 时 / 分 / 秒。
 */
const props = defineProps({
  tile: { type: Object, required: true },
  labelHidden: { type: Boolean, default: false },
  selecting: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
})

/**
 * 春节（农历正月初一）对应的公历日期。
 *
 * 农历换算要一整张历法表，这里只把往后十几年的结果列出来：
 * 表里没有的年份退回元旦，不猜。
 */
const SPRING = {
  2025: '2025-01-29',
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
  2029: '2029-02-13',
  2030: '2030-02-03',
  2031: '2031-01-23',
  2032: '2032-02-11',
  2033: '2033-01-31',
  2034: '2034-02-19',
  2035: '2035-02-08',
  2036: '2036-01-28',
  2037: '2037-02-15',
  2038: '2038-02-04',
  2039: '2039-01-24',
  2040: '2040-02-12',
}

const FESTIVALS = { newyear: '元旦', spring: '春节', national: '国庆' }

const config = computed(() => (props.tile.payload && props.tile.payload.config) || {})

const expanded = computed(
  () => (Number(props.tile.w) || 1) >= 2 && (Number(props.tile.h) || 1) >= 2
)

const wide = computed(() => (Number(props.tile.w) || 1) >= 2)

const now = ref(Date.now())
let timer = 0

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
  }
})

/** 到下一个 1 月 1 日 / 10 月 1 日。 */
function nextFixed(month, day) {
  const today = new Date(now.value)
  const at = new Date(today.getFullYear(), month - 1, day, 0, 0, 0)

  if (at.getTime() <= today.getTime()) {
    at.setFullYear(at.getFullYear() + 1)
  }

  return at
}

function nextSpring() {
  const today = new Date(now.value)
  const year = today.getFullYear()

  for (let i = 0; i < 20; i += 1) {
    const raw = SPRING[year + i]

    if (!raw) {
      break
    }

    const at = new Date(`${raw}T00:00:00`)

    if (at.getTime() > today.getTime()) {
      return at
    }
  }

  return null
}

const target = computed(() => {
  const c = config.value

  if (c.mode === 'custom' && c.target) {
    const at = new Date(String(c.target).replace(' ', 'T'))

    if (!Number.isNaN(at.getTime())) {
      return { at, name: c.name || '倒计时' }
    }
  }

  const key = FESTIVALS[c.festival] ? c.festival : 'newyear'

  if ('spring' === key) {
    const at = nextSpring()

    if (at) {
      return { at, name: c.name || FESTIVALS.spring }
    }
  } else if ('national' === key) {
    return { at: nextFixed(10, 1), name: c.name || FESTIVALS.national }
  }

  return { at: nextFixed(1, 1), name: c.name || FESTIVALS.newyear }
})

const parts = computed(() => {
  const diff = target.value.at.getTime() - now.value

  if (diff <= 0) {
    return { done: true, days: 0, hours: 0, minutes: 0, seconds: 0 }
  }

  const total = Math.floor(diff / 1000)

  return {
    done: false,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  }
})

const pad = (value) => String(value).padStart(2, '0')

const fullName = computed(() => target.value.name)

const dateText = computed(() => {
  const at = target.value.at

  return `${at.getMonth() + 1} 月 ${at.getDate()} 日`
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
    <!-- 1×1：只有一个天数 -->
    <span v-if="!expanded && !wide" class="cd is-tiny">
      <span class="cd__num">{{ parts.done ? '—' : parts.days }}</span>
      <span class="cd__unit">{{ parts.done ? '已过' : '天' }}</span>
    </span>

    <!-- 1×2 / 2×1：名字 + 天数 -->
    <span v-else-if="!expanded" class="cd is-line" :class="{ 'is-tall': !wide }">
      <span class="cd__name">{{ fullName }}</span>
      <span class="cd__big">
        {{ parts.done ? '已过' : parts.days }}
        <small v-if="!parts.done">天</small>
      </span>
      <span class="cd__date">{{ dateText }}</span>
    </span>

    <!-- 2×2 / 2×4：展开到天 / 时 / 分 / 秒 -->
    <span v-else class="cd is-full">
      <span class="cd__head">
        <span class="cd__name">{{ fullName }}</span>
        <span class="cd__date">{{ dateText }}</span>
      </span>

      <span v-if="parts.done" class="cd__over">已经过去了</span>

      <span v-else class="cd__grid">
        <span class="cd__cell">
          <span class="cd__value">{{ parts.days }}</span>
          <span class="cd__label">天</span>
        </span>
        <span class="cd__cell">
          <span class="cd__value">{{ pad(parts.hours) }}</span>
          <span class="cd__label">时</span>
        </span>
        <span class="cd__cell">
          <span class="cd__value">{{ pad(parts.minutes) }}</span>
          <span class="cd__label">分</span>
        </span>
        <span class="cd__cell">
          <span class="cd__value">{{ pad(parts.seconds) }}</span>
          <span class="cd__label">秒</span>
        </span>
      </span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  .cd {
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    background: linear-gradient(150deg, #ffffff 0%, #f4f8ff 70%, #e9f1ff 100%);
    color: var(--ut-ink);
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .cd__name {
    color: var(--ut-accent);
    font-weight: 600;
  }

  .cd__date {
    color: rgba(60, 60, 67, 0.62);
    font-size: 0.82em;
  }

  .cd__num,
  .cd__big {
    color: var(--ut-ink);
    font-size: 2.5em;
    font-weight: 700;
    letter-spacing: 0.02em;
    line-height: 1;
  }

  .cd__big small {
    margin-left: 0.14em;
    color: var(--ut-accent);
    font-size: 0.4em;
    font-weight: 400;
  }

  .cd__unit {
    color: var(--ut-accent);
    font-size: 0.9em;
  }

  /* 1×1 */
  .cd.is-tiny {
    align-items: center;
    justify-content: center;
    gap: 0.1em;
  }

  /* 1×2 / 2×1 */
  .cd.is-line {
    align-items: center;
    justify-content: center;
    gap: 0.3em;
    padding: 0 0.9em;
  }

  .cd.is-line.is-tall {
    gap: 0.45em;
  }

  /* 2×2 / 2×4 */
  .cd.is-full {
    padding: 0.75em 0.9em;
    gap: 0.6em;
  }

  .cd__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.6em;
  }

  .cd__head .cd__name {
    font-size: 1.05em;
  }

  .cd__grid {
    flex: 1;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 0.45em;
    min-height: 0;
  }

  .cd__cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.15em;
    border-radius: 0.65em;
    background: rgba(0, 132, 255, 0.08);
  }

  .cd__value {
    color: var(--ut-accent);
    font-size: 1.7em;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .cd__label {
    color: rgba(60, 60, 67, 0.6);
    font-size: 0.76em;
  }

  .cd__over {
    flex: 1;
    display: grid;
    place-items: center;
    color: var(--ut-ink-dim);
    font-size: 1.1em;
  }
</style>
