<script setup>
import { state, setSetting, resetClockSettings } from '../store.js'

/**
 * 时间设置。六个开关决定时钟上显示哪几段，下面三项管外观。
 *
 * 字体这里给的是四套常用系统栈 + 四款随插件走的内置字体
 * （真实字体栈在 store.js 的 CLOCK_FONTS 里，内置字体的文件在 src/fonts/），
 * 大小是 px，颜色走色板 —— 第一个蓝灰色点是默认色。
 */
const s = state.settings

const TOGGLES = [
  { key: 'clock_time', label: '时间显示' },
  { key: 'clock_lunar', label: '农历显示' },
  { key: 'clock_week', label: '星期显示' },
  { key: 'clock_date', label: '日期显示' },
  { key: 'clock_24h', label: '24 小时制' },
  { key: 'clock_second', label: '精确到秒' },
]

const FONTS = [
  { id: 'default', label: '默认' },
  { id: 'mono', label: '等宽' },
  { id: 'serif', label: '衬线' },
  { id: 'round', label: '圆体' },
  // 下面四个是随插件走的内置字体，授权都是可打包可嵌入的（见 fonts/LICENSE.txt）
  { id: 'aileron', label: 'Aileron' },
  { id: 'corben', label: 'Corben' },
  { id: 'frick', label: 'Frick' },
  { id: 'dseg', label: '数码管' },
]

const COLORS = [
  '#24364b', '#ffffff', '#22d3ee', '#3b82f6', '#8b5cf6', '#22c55e',
  '#eab308', '#f97316', '#ef4444', '#ec4899',
]

function clamp(value, min, max) {
  const n = Number(value)

  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))
}

function setSize(value) {
  setSetting('clock_size', clamp(value, 24, 160))
}
</script>

<template>
  <div class="clock-settings">
    <h3 class="group">显示内容</h3>

    <div v-for="item in TOGGLES" :key="item.key" class="field" :data-setting-key="item.key">
      <label class="field__label">{{ item.label }}</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s[item.key] !== false }"
          type="button"
          :aria-pressed="s[item.key] !== false"
          @click="setSetting(item.key, s[item.key] === false)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <h3 class="group">其他设置</h3>

    <div class="field" data-setting-key="clock_font">
      <label class="field__label">时间字体</label>
      <div class="field__ctl is-end">
        <div class="pick">
          <select
            class="select"
            :value="s.clock_font || 'default'"
            @change="setSetting('clock_font', $event.target.value)"
          >
            <option v-for="font in FONTS" :key="font.id" :value="font.id">{{ font.label }}</option>
          </select>
          <span class="pick__caret" aria-hidden="true">▾</span>
        </div>
      </div>
    </div>

    <div class="field" data-setting-key="clock_size">
      <label class="field__label">时间大小</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="24"
          max="160"
          step="1"
          :value="s.clock_size"
          @input="setSize($event.target.value)"
        >
        <input
          class="num"
          type="number"
          min="24"
          max="160"
          :value="s.clock_size"
          @change="setSize($event.target.value)"
        >
      </div>
    </div>

    <div class="field" data-setting-key="clock_color">
      <label class="field__label">文字颜色</label>
      <div class="field__ctl is-end">
        <div class="colors">
          <button
            v-for="item in COLORS"
            :key="item"
            class="dot"
            :class="{ 'is-on': s.clock_color === item }"
            type="button"
            :title="item"
            :style="{ background: item }"
            @click="setSetting('clock_color', item)"
          />
          <label class="dot is-custom" :style="{ background: s.clock_color || '#ffffff' }">
            <input
              type="color"
              :value="s.clock_color || '#ffffff'"
              @input="setSetting('clock_color', $event.target.value)"
            >
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>.clock-settings {
    padding: 4px 2px 24px;
  }


  .pick {
    position: relative;
    display: inline-flex;
  }

  .colors {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .dot {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 50%;
    transition: box-shadow var(--ut-dur) var(--ut-ease);
  }

  .dot:hover {
    box-shadow: 0 0 0 3px var(--ut-accent-weak);
  }

  .dot.is-on {
    box-shadow: 0 0 0 2px rgba(0, 132, 255, 0.6);
  }

  .dot.is-custom {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;

    background: conic-gradient(#f87171, #fbbf24, #4ade80, #38bdf8, #a78bfa, #f87171) !important;
  }

  .dot.is-custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
</style>
