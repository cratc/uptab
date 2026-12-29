<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WidgetFrame from '../WidgetFrame.vue'
import { shift, humanize, hhmm, earned, money } from './moyu.js'

/**
 * 摸鱼倒计时磁贴。
 *
 * 报三件事：离下班还有多久、今天过了多少、已经摸到多少钱。
 * 尺寸分三档：
 *   1×1          只剩一个大数字（小时数或分钟数）
 *   1×2 / 2×1    倒计时 + 进度条
 *   2×2 / 2×4    展开成三块：还剩 / 已工作 / 已到手，配进度条
 *
 * 全靠本机时间算，不请求接口。钱那一项没填月薪就不显示。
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

onMounted(() => {
  // 秒级刷新只在展开态有意义，小尺寸 30 秒一跳就够
  const step = expanded.value ? 1000 : 30000

  timer = window.setInterval(() => {
    now.value = new Date()
  }, step)
})

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
  }
})

const clockIn = computed(() => config.value.clockIn || '09:00')
const clockOut = computed(() => config.value.clockOut || '18:00')

const s = computed(() => shift(clockIn.value, clockOut.value, now.value))

const leftText = computed(() => {
  if (!s.value) {
    return '时间没填对'
  }

  if (s.value.state === 'before') {
    return '还没上班'
  }

  if (s.value.state === 'after') {
    return '已下班'
  }

  return humanize(s.value.left, expanded.value)
})

const big = computed(() => {
  if (!s.value || s.value.state !== 'working') {
    return s.value && s.value.state === 'after' ? '✓' : '—'
  }

  const left = s.value.left

  return left >= 60 ? String(Math.floor(left / 60)) : String(Math.floor(left))
})

const bigUnit = computed(() => {
  if (!s.value || s.value.state !== 'working') {
    return ''
  }

  return s.value.left >= 60 ? '小时' : '分钟'
})

const progressPct = computed(() => Math.round((s.value ? s.value.progress : 0) * 100))

const todayMoney = computed(() => earned(config.value.salary, s.value ? s.value.progress : 0, now.value))

const workedText = computed(() => (s.value ? humanize(s.value.elapsed) : '—'))
const rangeText = computed(() => `${clockIn.value} → ${clockOut.value}`)
</script>

<template>
  <WidgetFrame
    :tile="tile"
    :label-hidden="labelHidden"
    :selecting="selecting"
    :selected="selected"
    :preview="preview"
  >
    <!-- 1×1：一个大数字 -->
    <span v-if="!expanded && !wide" class="my is-tiny">
      <span class="my__num">{{ big }}</span>
      <span class="my__unit">{{ bigUnit || leftText }}</span>
    </span>

    <!-- 1×2 / 2×1：倒计时 + 进度条 -->
    <span v-else-if="!expanded" class="my is-line" :class="{ 'is-tall': !wide }">
      <span class="my__head">
        <span class="my__name">摸鱼倒计时</span>
        <span class="my__range">{{ rangeText }}</span>
      </span>
      <span class="my__big">{{ leftText }}</span>
      <span class="my__bar"><i :style="{ width: progressPct + '%' }" /></span>
    </span>

    <!-- 2×2 / 2×4：三块 + 进度条 -->
    <span v-else class="my is-full">
      <span class="my__head">
        <span class="my__name">摸鱼倒计时</span>
        <span class="my__range">{{ rangeText }}</span>
      </span>

      <span class="my__cells">
        <span class="my__cell">
          <span class="my__cell-v">{{ leftText }}</span>
          <span class="my__cell-l">还剩</span>
        </span>
        <span class="my__cell">
          <span class="my__cell-v">{{ workedText }}</span>
          <span class="my__cell-l">已工作</span>
        </span>
        <span class="my__cell">
          <span class="my__cell-v">{{ todayMoney === null ? '—' : '¥' + money(todayMoney) }}</span>
          <span class="my__cell-l">已到手</span>
        </span>
      </span>

      <span class="my__bar"><i :style="{ width: progressPct + '%' }" /></span>
      <span class="my__foot">今天过了 {{ progressPct }}%</span>
    </span>
  </WidgetFrame>
</template>

<style scoped>
  /* 青色系，跟倒计时的蓝、纪念日的粉分开，一眼能认出是哪块 */
  .my {
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    background: linear-gradient(150deg, #ffffff 0%, #effbf8 68%, #d8f3ec 100%);
    color: var(--ut-ink);
    font-size: calc(var(--ut-icon-size) * 0.155);
  }

  .my__name {
    color: #0f9b84;
    font-weight: 600;
  }

  .my__range {
    color: rgba(60, 60, 67, 0.58);
    font-size: 0.78em;
    font-variant-numeric: tabular-nums;
  }

  .my__num {
    color: var(--ut-ink);
    font-size: 2.6em;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .my__unit {
    color: #0f9b84;
    font-size: 0.86em;
  }

  .my__big {
    color: var(--ut-ink);
    font-size: 1.7em;
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  .my__bar {
    display: block;
    width: 100%;
    height: 0.32em;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(15, 155, 132, 0.16);
  }

  .my__bar i {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #24c2a5, #0f9b84);
    transition: width var(--ut-dur-slow) linear;
  }

  /* 1×1 */
  .my.is-tiny {
    align-items: center;
    justify-content: center;
    gap: 0.12em;
  }

  /* 1×2 / 2×1 */
  .my.is-line {
    justify-content: center;
    gap: 0.4em;
    padding: 0 0.9em;
  }

  .my.is-line .my__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5em;
  }

  .my.is-line .my__big {
    text-align: center;
  }

  /* 2×2 / 2×4 */
  .my.is-full {
    padding: 0.75em 0.9em;
    gap: 0.45em;
  }

  .my__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5em;
  }

  .my__cells {
    flex: 1;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 0.4em;
    min-height: 0;
  }

  .my__cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.14em;
    border-radius: 0.6em;
    background: rgba(15, 155, 132, 0.08);
    overflow: hidden;
  }

  .my__cell-v {
    max-width: 100%;
    overflow: hidden;
    padding: 0 0.3em;
    color: #0f9b84;
    font-size: 1.05em;
    font-weight: 700;
    line-height: 1.15;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .my__cell-l {
    color: rgba(60, 60, 67, 0.6);
    font-size: 0.72em;
  }

  .my__foot {
    color: rgba(60, 60, 67, 0.6);
    font-size: 0.76em;
    text-align: center;
  }
</style>
