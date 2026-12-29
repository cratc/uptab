<script setup>
import { state, setSetting, resetClockSettings } from '../store.js'

/**
 * 时间设置。六个开关决定时钟上显示哪几段，下面三项管外观。
 *
 * 字体这里给的是四套常用系统栈 + 四款随插件走的内置字体
 * （真实字体栈在 store.js 的 CLOCK_FONTS 里，内置字体的文件在 src/fonts/），
 * 大小是 px，颜色走色板 —— 第一个白点是默认色。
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
  '#ffffff', '#22d3ee', '#3b82f6', '#8b5cf6', '#22c55e',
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

<style scoped>
  .clock-settings {
    padding: 4px 2px 24px;
  }

  .group {
    margin: 6px 0 10px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.16em;
  }

  .group:not(:first-child) {
    margin-top: 26px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 12px 2px;
    border-bottom: 1px solid var(--ut-line);
  }

  .field__label {
    flex: 0 0 108px;
    font-size: 13.5px;
  }

  .field__ctl {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .field__ctl.is-end {
    justify-content: flex-end;
  }

  .range {
    flex: 1;
    min-width: 0;
    height: 4px;
    appearance: none;
    border-radius: 999px;
    background: var(--ut-fill-2);
    outline: none;
  }

  .range::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--ut-accent);
    cursor: pointer;
    box-shadow: var(--ut-shadow-sm);
  }

  .num {
    width: 62px;
    padding: 6px 8px;
    border: 1px solid var(--ut-line);
    border-radius: 9px;
    background: var(--ut-fill);
    font-size: 13px;
    text-align: center;
  }

  /* 原生 select 长得各平台一样，自己包一层给它配个箭头 */
  .pick {
    position: relative;
    display: inline-flex;
  }

  .select {
    appearance: none;
    min-width: 120px;
    padding: 7px 30px 7px 12px;
    border: 1px solid var(--ut-line);
    border-radius: 10px;
    background: var(--ut-fill);
    color: var(--ut-ink);
    font-size: 13px;
    cursor: pointer;
  }

  .select:focus {
    border-color: rgba(0, 132, 255, 0.5);
    outline: none;
  }

  .select option {
    background: #ffffff;
    color: var(--ut-ink);
  }

  .pick__caret {
    position: absolute;
    top: 50%;
    right: 12px;
    transform: translateY(-50%);
    color: var(--ut-ink-dim);
    font-size: 10px;
    pointer-events: none;
  }

  .switch {
    position: relative;
    flex: 0 0 auto;
    width: 44px;
    height: 24px;
    padding: 2px;
    border-radius: 999px;
    background: rgba(120, 120, 128, 0.32);
    transition: background var(--ut-dur-slow) var(--ut-ease);
  }

  .switch__dot {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    transition: transform var(--ut-dur-slow) var(--ut-ease);
  }

  .switch.is-on {
    background: var(--ut-primary);
  }

  .switch.is-on .switch__dot {
    transform: translateX(20px);
  }

  .colors {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .dot {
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
    /* 自定义那个点露个彩虹角，跟纯色点区分开 */
    background: conic-gradient(#f87171, #fbbf24, #4ade80, #38bdf8, #a78bfa, #f87171) !important;
  }

  .dot.is-custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .reset {
    display: block;
    margin: 28px auto 0;
    padding: 10px 20px;
    border-radius: 999px;
    color: var(--ut-danger);
    font-size: 13px;
    transition: background var(--ut-dur-slow) var(--ut-ease);
  }

  .reset:hover {
    background: rgba(224, 131, 111, 0.12);
  }
</style>
