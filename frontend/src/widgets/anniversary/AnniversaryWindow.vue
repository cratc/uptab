<script setup>
import { computed } from 'vue'
import { state } from '../../store.js'
import { parseDay, countUpDays, daysToAnniversary, anniversaryYears } from './anniversary.js'

/**
 * 纪念日窗口（点磁贴打开）。
 *
 * 磁贴只够报一个数字，细节放这里：起始日、正数第几天、到下一个周年还有多久、
 * 已经过了几个周年，以及今年内还剩下的同月同日。
 *
 * 用的是全站那套 .daily-mask / .daily-window，不自己写弹窗外壳。
 */
const props = defineProps({ tile: { type: Object, required: true } })

const config = computed(() => (props.tile.payload && props.tile.payload.config) || {})
const base = computed(() => parseDay(config.value.date))
const now = new Date()

const title = computed(() => config.value.name || '纪念日')

const rows = computed(() => {
  const at = base.value

  if (!at) {
    return []
  }

  const days = countUpDays(at, now)
  const left = daysToAnniversary(at, now)
  const years = anniversaryYears(at, now)
  const dateText = `${at.getFullYear()} 年 ${at.getMonth() + 1} 月 ${at.getDate()} 日`

  return [
    { key: '起始日', value: dateText },
    { key: '已经过去', value: days >= 1 ? `${days} 天` : '还没到' },
    { key: '到下一个周年', value: left === 0 ? '就是今天' : left === null ? '—' : `${left} 天` },
    { key: '周期', value: years === null ? '—' : years > 0 ? `第 ${years} 周年` : '第 1 年内' },
    { key: '换成年', value: days >= 1 ? `${(days / 365).toFixed(1)} 年` : '—' },
  ]
})

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const weekday = computed(() => (base.value ? `星期${WEEK[base.value.getDay()]}` : ''))
</script>

<template>
  <div class="daily-mask" @click.self="state.dailyWindow = null">
    <section
      class="daily-window"
      v-dialog-focus="() => (state.dailyWindow = null)"
      role="dialog"
      aria-label="纪念日"
      aria-modal="true"
    >
      <header>
        <strong>{{ title }}</strong>
        <span v-if="weekday">{{ weekday }}</span>
        <button type="button" @click="state.dailyWindow = null">关闭</button>
      </header>

      <p v-if="!base">这个纪念日还没填日期。右键磁贴 →「设置」里选一个日期。</p>

      <template v-else>
        <dl class="an-rows">
          <template v-for="row in rows" :key="row.key">
            <dt>{{ row.key }}</dt>
            <dd>{{ row.value }}</dd>
          </template>
        </dl>

        <p>日期按公历计算，起始当天算第 1 天。农历纪念日不支持。</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
  .an-rows {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 18px;
    margin: 14px 0;
  }

  .an-rows dt {
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  .an-rows dd {
    margin: 0;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
</style>
