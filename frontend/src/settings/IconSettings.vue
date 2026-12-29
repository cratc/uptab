<script setup>
import { computed } from 'vue'
import { state, setSetting, resetIconSettings } from '../store.js'

/**
 * 图标设置。改哪一项，墙上的图标当次就变；存库走 store 的防抖，
 * 所以拖完手一松就会落库，刷新后还在。
 *
 * 数值与默认值取自 docs/外观记录.md 的截图。
 */
const s = state.settings

const SIZE_RANGES = [
  { key: 'icon_radius', label: '图标圆角', min: 0, max: 40 },
  { key: 'icon_size', label: '图标大小', min: 40, max: 160 },
  { key: 'icon_opacity', label: '不透明度', min: 10, max: 100 },
]

const gapLinked = computed(() => !!s.gap_link)

function clamp(value, min, max) {
  const n = Number(value)

  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))
}

function setRange(key, value, min, max) {
  setSetting(key, clamp(value, min, max))
}

/** 行列联动打开时，一个滑块带动两个值。 */
function setLinkedGap(value) {
  const v = clamp(value, 0, 90)
  setSetting('gap_row', v)
  s.gap_col = v
}

function toggleGapLink() {
  const next = !s.gap_link
  setSetting('gap_link', next)

  if (next) {
    setLinkedGap(s.gap_row)
  }
}
</script>

<template>
  <div class="icon-settings">
    <!-- 更好的圆角 -->
    <div class="smooth" data-setting-key="radius_smooth">
      <span class="smooth__preview" :style="{ borderRadius: s.icon_radius + 'px' }" aria-hidden="true" />

      <div class="smooth__text">
        <strong>更好的圆角</strong>
        <small>为圆角启用 G2 连续，使其更加自然</small>
      </div>

      <button
        class="switch"
        :class="{ 'is-on': s.radius_smooth }"
        type="button"
        :aria-pressed="!!s.radius_smooth"
        @click="setSetting('radius_smooth', !s.radius_smooth)"
      >
        <span class="switch__dot" />
      </button>
    </div>

    <h3 class="group">尺寸</h3>

    <div v-for="item in SIZE_RANGES" :key="item.key" class="field" :data-setting-key="item.key">
      <label class="field__label">{{ item.label }}</label>

      <div class="field__ctl">
        <input
          class="range"
          type="range"
          :min="item.min"
          :max="item.max"
          step="1"
          :value="s[item.key]"
          @input="setRange(item.key, $event.target.value, item.min, item.max)"
        >
        <input
          class="num"
          type="number"
          :min="item.min"
          :max="item.max"
          :value="s[item.key]"
          @change="setRange(item.key, $event.target.value, item.min, item.max)"
        >
      </div>
    </div>

    <h3 class="group">图标间距</h3>

    <div class="field">
      <label class="field__label">行列联动调整</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': gapLinked }"
          type="button"
          :aria-pressed="gapLinked"
          @click="toggleGapLink"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div v-if="gapLinked" class="field" data-setting-key="gap_row">
      <label class="field__label">图标间距</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="0"
          max="90"
          step="1"
          :value="s.gap_row"
          @input="setLinkedGap($event.target.value)"
        >
        <input
          class="num"
          type="number"
          min="0"
          max="90"
          :value="s.gap_row"
          @change="setLinkedGap($event.target.value)"
        >
      </div>
    </div>

    <template v-else>
      <div class="field" data-setting-key="gap_row">
        <label class="field__label">行间距</label>
        <div class="field__ctl">
          <input
            class="range"
            type="range"
            min="0"
            max="90"
            step="1"
            :value="s.gap_row"
            @input="setRange('gap_row', $event.target.value, 0, 90)"
          >
          <input
            class="num"
            type="number"
            min="0"
            max="90"
            :value="s.gap_row"
            @change="setRange('gap_row', $event.target.value, 0, 90)"
          >
        </div>
      </div>

      <div class="field" data-setting-key="gap_col">
        <label class="field__label">列间距</label>
        <div class="field__ctl">
          <input
            class="range"
            type="range"
            min="0"
            max="90"
            step="1"
            :value="s.gap_col"
            @input="setRange('gap_col', $event.target.value, 0, 90)"
          >
          <input
            class="num"
            type="number"
            min="0"
            max="90"
            :value="s.gap_col"
            @change="setRange('gap_col', $event.target.value, 0, 90)"
          >
        </div>
      </div>
    </template>

    <h3 class="group">其他设置</h3>

    <div class="field">
      <label class="field__label">图标自动换行</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.auto_wrap }"
          type="button"
          @click="setSetting('auto_wrap', !s.auto_wrap)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field">
      <label class="field__label">页面布局模式</label>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            type="button"
            :class="{ 'is-on': s.layout_mode === 'compact' }"
            @click="setSetting('layout_mode', 'compact')"
          >
            紧凑
          </button>
          <button
            type="button"
            :class="{ 'is-on': s.layout_mode === 'free' }"
            @click="setSetting('layout_mode', 'free')"
          >
            自由
          </button>
        </div>
      </div>
    </div>

    <div class="field">
      <label class="field__label">图标名称大小</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="10"
          max="24"
          step="1"
          :value="s.label_size"
          @input="setRange('label_size', $event.target.value, 10, 24)"
        >
        <input
          class="num"
          type="number"
          min="10"
          max="24"
          :value="s.label_size"
          @change="setRange('label_size', $event.target.value, 10, 24)"
        >
        <button
          class="chip"
          type="button"
          :class="{ 'is-on': s.label_hidden }"
          @click="setSetting('label_hidden', !s.label_hidden)"
        >
          无字模式
        </button>
      </div>
    </div>

    <div class="field">
      <label class="field__label">图标分布宽度</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="20"
          :max="s.spread_unit === 'pixel' ? 2000 : 100"
          step="1"
          :value="s.spread_width"
          @input="setRange('spread_width', $event.target.value, 10, s.spread_unit === 'pixel' ? 2000 : 100)"
        >
        <input
          class="num"
          type="number"
          min="1"
          :max="s.spread_unit === 'pixel' ? 2000 : 100"
          :value="s.spread_width"
          @change="setRange('spread_width', $event.target.value, 1, s.spread_unit === 'pixel' ? 2000 : 100)"
        >
        <div class="seg">
          <button
            type="button"
            :class="{ 'is-on': s.spread_unit === 'percent' }"
            @click="setSetting('spread_unit', 'percent')"
          >
            比例
          </button>
          <button
            type="button"
            :class="{ 'is-on': s.spread_unit === 'pixel' }"
            @click="setSetting('spread_unit', 'pixel')"
          >
            像素
          </button>
        </div>
      </div>
    </div>

    <div class="field">
      <label class="field__label">与搜索框间隔</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="0"
          max="20"
          step="1"
          :value="s.search_gap"
          @input="setRange('search_gap', $event.target.value, 0, 20)"
        >
        <input
          class="num"
          type="number"
          min="0"
          max="20"
          :value="s.search_gap"
          @change="setRange('search_gap', $event.target.value, 0, 20)"
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
  .icon-settings {
    padding: 4px 2px 24px;
  }

  .smooth {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px;
    border: 1px solid var(--ut-line);
    border-radius: 16px;
    background: var(--ut-fill-3);
  }

  .smooth__preview {
    flex: 0 0 auto;
    width: 62px;
    height: 62px;
    background: linear-gradient(140deg, #7aa2ff, #3d63b5);
    box-shadow: var(--ut-shadow-sm);
  }

  .smooth__text {
    flex: 1;
    display: grid;
    gap: 4px;
  }

  .smooth__text strong {
    font-size: 14px;
    font-weight: 600;
  }

  .smooth__text small {
    color: var(--ut-ink-dim);
    font-size: 12.5px;
  }

  .group {
    margin: 26px 0 10px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.16em;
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

  .seg {
    display: inline-flex;
    padding: 3px;
    border-radius: 999px;
    background: var(--ut-fill);
  }

  .seg button {
    padding: 5px 14px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .seg button.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .chip {
    padding: 6px 12px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease), border-color var(--ut-dur) var(--ut-ease);
  }

  .chip.is-on {
    border-color: transparent;
    background: var(--ut-primary);
    color: #fff;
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
