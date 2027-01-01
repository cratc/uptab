<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { state } from '../store.js'
import { lunarText } from '../data/lunar.js'

/**
 * 桌面时钟。显示什么、多大、什么颜色，全由「设置 → 时间设置」决定。
 *
 * 尺寸/颜色/字体走 CSS 变量（--ut-clock-*，见 store.js 的 cssVars），
 * 六个开关决定渲染哪几段。
 */
const now = ref(new Date())

// 秒跳动才有必要每秒刷；但对齐到整秒更顺眼，就直接 1s 一跳，开销可忽略。
let timer = 0

onMounted(() => {
  now.value = new Date()
  timer = setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onBeforeUnmount(() => clearInterval(timer))

const s = state.settings
const pad = (n) => String(n).padStart(2, '0')

// 这几个开关默认都是「开」，设置还没从后端回来时（undefined）也当开，免得闪一下。
const on = (value) => (value === undefined || value === null ? true : !!value)

const time = computed(() => {
  const d = now.value
  const h24 = on(s.clock_24h)
  const withSecond = on(s.clock_second)
  const h = h24 ? d.getHours() : d.getHours() % 12 || 12

  let out = `${h24 ? pad(h) : h}:${pad(d.getMinutes())}`

  if (withSecond) {
    out += `:${pad(d.getSeconds())}`
  }

  return h24 ? out : `${out} ${d.getHours() < 12 ? 'AM' : 'PM'}`
})

/**
 * 时间拆成一格一字的数组。数字各自占一个「0」宽的固定格子 ——
 * Corben / Frick 这类比例字体的「1」比「0」窄一大截，不固定格子的话
 * 秒针每跳一下整行都会左右晃。冒号和空格保持自身宽度。
 */
const timeChars = computed(() =>
  Array.from(time.value, (ch) => ({ ch, cell: ch >= '0' && ch <= '9' }))
)

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

const dateText = computed(() => {
  const d = now.value

  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`
})

const weekText = computed(() => `星期${WEEK[now.value.getDay()]}`)

const lunar = computed(() => lunarText(now.value))

const showDate = computed(() => on(s.clock_date))
const showWeek = computed(() => on(s.clock_week))
const showLunar = computed(() => on(s.clock_lunar) && !!lunar.value)

// 日期 / 星期 / 农历三段，各自开关，全关掉就不渲染这一行
const hasSub = computed(() => showDate.value || showWeek.value || showLunar.value)
</script>

<template>
  <div v-if="on(s.clock_time)" class="clock">
    <div class="clock__time">
      <span
        v-for="(one, index) in timeChars"
        :key="index"
        class="clock__ch"
        :class="{ 'is-cell': one.cell }"
      >{{ one.ch }}</span>
    </div>

    <div v-if="hasSub" class="clock__sub">
      <span v-if="showDate">{{ dateText }}</span>
      <span v-if="showWeek">{{ weekText }}</span>
      <span v-if="showLunar">农历{{ lunar }}</span>
    </div>
  </div>
</template>

<style scoped>
  .clock {
    text-align: center;
    color: var(--ut-clock-color, var(--ut-ink));
    font-family: var(--ut-clock-font, inherit);
    user-select: none;
  }

  .clock__time {
    font-size: var(--ut-clock-size, 64px);
    font-weight: 200;
    line-height: 1;
    letter-spacing: -0.055em;
    /* 秒数跳动时不让整行左右抖 */
    font-variant-numeric: tabular-nums;
    text-shadow: 0 2px 20px rgba(40, 66, 88, 0.08);
  }

  .clock__ch {
    display: inline-block;
    text-align: center;
  }

  /*
   * 数字固定占一个「0」宽的格子（1ch 就是当前字体里 0 的宽度）。
   * 光靠 tabular-nums 治不了 Corben / Frick 这种把宽度写死在 hmtx 里的比例字体，
   * 只有把格子定死，秒数怎么跳整行都不会晃。
   */
  .clock__ch.is-cell {
    width: 1ch;
  }

  .clock__sub {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 14px;
    margin-top: 18px;
    font-size: 12px;
    letter-spacing: 0.08em;
    /*
     * 副行是日期 / 星期 / 农历，里面是汉字。要是跟着「时间字体」走，
     * 选到 7 段数码管那类字体时汉字会整体回退、阿拉伯数字却变成数码管，
     * 看着就散了。所以副行固定用系统字体，只让时间那行吃设置。
     */
    font-family: "HarmonyOS Sans SC", MiSans, "PingFang SC", "Microsoft YaHei UI",
      "Microsoft YaHei", system-ui, sans-serif;
    /* 副行跟着主色淡一档，别再单独配一个颜色 */
    opacity: 0.65;
  }

  @media (max-width: 768px) {
    .clock { width: 100%; min-width: 0; max-width: 100%; }
    .clock__time { font-size: clamp(40px, 12vw, 60px); }
    .clock__sub { gap: 4px 10px; font-size: 12px; letter-spacing: 0.04em; }
  }
</style>
