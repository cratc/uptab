<script setup>
import { computed } from 'vue'
import { state, setSetting, resetDockSettings, dockTintColors } from '../store.js'

/**
 * 底栏设置。
 *
 * 这里管两件事：
 *   1. 书签页内那一根（前端渲染，dock/Dock.vue）；
 *   2. 全站其他页面那一根（登录用户由 class-dock.php 服务端出，游客由同一文件
 *      里那段内联脚本读本地数据渲染）。
 *
 * 三处读的是同一组 dock_* 设置，所以调一次，全部一起变。
 * 数据也只有一份：登录用户在 uptab_items，游客在 localStorage，都是 zone='dock'。
 */
const s = state.settings

const SIZE_RANGES = [
  { key: 'dock_size', label: '图标大小', min: 50, max: 100 },
  { key: 'dock_gap', label: '图标间距', min: 4, max: 28 },
  { key: 'dock_padding', label: '内边距', min: 4, max: 28 },
  { key: 'dock_radius', label: '底栏圆角', min: 0, max: 40 },
  { key: 'dock_icon_radius', label: '图标圆角', min: 0, max: 26 },
]

const LOOK_RANGES = [
  { key: 'dock_opacity', label: '背景不透明度', min: 0, max: 100 },
  { key: 'dock_blur', label: '毛玻璃强度', min: 0, max: 60 },
  { key: 'dock_bottom', label: '距底边', min: 4, max: 120 },
]

/*
 * 玻璃色调。「自动」是书签页用白、全站页面用纯黑压暗 ——
 * 因为书签页有壁纸，白 tint 提亮后通透；而全站页面本身已经是最亮的浅灰，
 * 提亮等于什么都没做，只能反过来压暗才看得出是一块玻璃。
 */
const TINTS = [
  { value: 'auto', label: '自动' },
  { value: 'white', label: '白' },
  { value: 'blue', label: '淡蓝' },
  { value: 'dark', label: '纯黑' },
]

const GLASSES = [
  { value: 'liquid', label: '液态' },
  { value: 'frost', label: '毛玻璃' },
]

const TINT_HINT = {
  auto: '书签页用白、全站页面用纯黑压暗，两边各取最优',
  white: '提亮背景，彩色壁纸上最通透；白底页面上几乎看不出边界',
  blue: '淡蓝，和站点强调色同源；白底页面上也能看见',
  dark: '不带任何色相，只把背景压暗；白底页面上最清楚',
}

const POSITIONS = [
  { value: 'center', label: '居中' },
  { value: 'left', label: '左下' },
  { value: 'right', label: '右下' },
]

function clamp(value, min, max) {
  const n = Number(value)

  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))
}

function setRange(key, value, min, max) {
  setSetting(key, clamp(value, min, max))
}

/** 预览条：跟真实底栏同一套变量，调哪个当场看得到。预览按「书签页那根」算色调。 */
const previewVars = computed(() => {
  const tint = dockTintColors(s, true)
  const alpha = clamp(s.dock_opacity === undefined ? 68 : s.dock_opacity, 0, 100) / 100

  return {
    '--p-size': `${clamp(s.dock_size || 60, 50, 100)}px`,
    '--p-gap': `${clamp(s.dock_gap || 15, 4, 28)}px`,
    '--p-pad': `${clamp(s.dock_padding || 10, 4, 28)}px`,
    '--p-radius': `${clamp(s.dock_radius || 22, 0, 40)}px`,
    '--p-icon-radius': `${clamp(s.dock_icon_radius || 12, 0, 26)}px`,
    '--p-blur': `${clamp(s.dock_blur === undefined ? 36 : s.dock_blur, 0, 60)}px`,
    '--p-fill': tint.fill(alpha),
    '--p-line': tint.line,
    '--p-shine': tint.shine,
    '--p-rim': tint.rim,
    '--p-sat': tint.sat,
    '--p-bright': tint.bright,
  }
})
</script>

<template>
  <div class="dock-settings">
    <div class="preview">
      <div
        class="preview__bar"
        :class="{ 'is-frost': s.dock_glass === 'frost' }"
        :style="previewVars"
        aria-hidden="true"
      >
        <span v-for="n in 4" :key="n" class="preview__item" />
      </div>
    </div>

    <h3 class="group">显示</h3>

    <div class="field" data-setting-key="dock_on_page">
      <div class="field__text">
        <label class="field__label">书签页显示底栏</label>
        <small class="field__hint">关掉后书签页里那根底栏不再出现</small>
      </div>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.dock_on_page !== false }"
          type="button"
          :aria-pressed="s.dock_on_page !== false"
          @click="setSetting('dock_on_page', !(s.dock_on_page !== false))"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="dock_home">
      <div class="field__text">
        <label class="field__label">左上角首页按钮</label>
        <small class="field__hint">书签页底栏左上角的房子图标，点了回站点首页；全站那根不加</small>
      </div>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.dock_home !== false }"
          type="button"
          :aria-pressed="s.dock_home !== false"
          @click="setSetting('dock_home', !(s.dock_home !== false))"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="dock_on_global">
      <div class="field__text">
        <label class="field__label">全站显示底栏</label>
        <small class="field__hint">书签页以外的页面也挂一根；登录用户读数据库，游客读浏览器本地那份</small>
      </div>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': !!s.dock_on_global }"
          type="button"
          :aria-pressed="!!s.dock_on_global"
          @click="setSetting('dock_on_global', !s.dock_on_global)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="dock_reserve">
      <div class="field__text">
        <label class="field__label">页面底部预留高度</label>
        <small class="field__hint">给页面补一截下边距，底栏就不会压住页脚；高度按底栏实际尺寸自动算</small>
      </div>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': !!s.dock_reserve }"
          type="button"
          :aria-pressed="!!s.dock_reserve"
          @click="setSetting('dock_reserve', !s.dock_reserve)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="dock_hide_below">
      <div class="field__text">
        <label class="field__label">窄屏隐藏阈值</label>
        <small class="field__hint">屏宽小于此值就隐藏，最小 320（填 320 等于不隐藏）</small>
      </div>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="320"
          max="1920"
          step="10"
          :value="s.dock_hide_below"
          @input="setRange('dock_hide_below', $event.target.value, 320, 1920)"
        >
        <input
          class="num"
          type="number"
          min="320"
          max="1920"
          step="10"
          :value="s.dock_hide_below"
          @change="setRange('dock_hide_below', $event.target.value, 320, 1920)"
        >
        <span class="unit">px</span>
      </div>
    </div>

    <div class="field" data-setting-key="dock_exclude">
      <div class="field__text">
        <label class="field__label">不显示的页面</label>
        <small class="field__hint">填页面 ID，逗号分隔；书签页本身就排除在外</small>
      </div>
      <div class="field__ctl">
        <input
          class="text"
          type="text"
          placeholder="例如 12, 34"
          spellcheck="false"
          :value="s.dock_exclude"
          @input="setSetting('dock_exclude', $event.target.value)"
        >
      </div>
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
        <span class="unit">px</span>
      </div>
    </div>

    <h3 class="group">外观</h3>

    <div class="field" data-setting-key="dock_tint">
      <div class="field__text">
        <label class="field__label">玻璃色调</label>
        <small class="field__hint">{{ TINT_HINT[s.dock_tint || 'auto'] }}</small>
      </div>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            v-for="item in TINTS"
            :key="item.value"
            type="button"
            :class="{ 'is-on': (s.dock_tint || 'auto') === item.value }"
            @click="setSetting('dock_tint', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="field" data-setting-key="dock_glass">
      <div class="field__text">
        <label class="field__label">玻璃风格</label>
        <small class="field__hint">
          {{ s.dock_glass === 'frost' ? '普通毛玻璃：只有模糊，没有边缘亮棱' : '液态：多一圈边缘亮棱与顶部光带，白底页面上更像一块玻璃' }}
        </small>
      </div>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            v-for="item in GLASSES"
            :key="item.value"
            type="button"
            :class="{ 'is-on': (s.dock_glass || 'liquid') === item.value }"
            @click="setSetting('dock_glass', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-for="item in LOOK_RANGES" :key="item.key" class="field" :data-setting-key="item.key">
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
        <span class="unit">{{ item.key === 'dock_opacity' ? '%' : 'px' }}</span>
      </div>
    </div>

    <div class="field" data-setting-key="dock_pos">
      <label class="field__label">位置</label>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            v-for="item in POSITIONS"
            :key="item.value"
            type="button"
            :class="{ 'is-on': (s.dock_pos || 'center') === item.value }"
            @click="setSetting('dock_pos', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .dock-settings {
    padding: 4px 2px 24px;
  }

  /* 预览：底纹用一条浅渐变代替真实页面背景，白毛玻璃在纯白背景上看不出边界。 */
  .preview {
    display: flex;
    justify-content: center;
    padding: 30px 20px;
    margin-bottom: 6px;
    border-radius: 16px;
    background: linear-gradient(135deg, #bdd3ff 0%, #cbc9ff 40%, #e0caff 72%, #f0daff 100%);
  }

  /* 结构与真实底栏一致：一根玻璃条里排图标，各设置项各管一层。 */
  .preview__bar {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--p-gap);
    padding: var(--p-pad);
    border: 1px solid var(--p-line);
    border-radius: var(--p-radius);
    background: var(--p-fill);
    backdrop-filter: blur(var(--p-blur)) saturate(var(--p-sat)) brightness(var(--p-bright));
    -webkit-backdrop-filter: blur(var(--p-blur)) saturate(var(--p-sat)) brightness(var(--p-bright));
    box-shadow:
      0 0 0 1px rgba(0, 0, 0, 0.05),
      0 12px 34px rgba(0, 0, 0, 0.12),
      inset 0 1px 0 var(--p-rim),
      inset 0 -1px 0 rgba(255, 255, 255, 0.28),
      inset 0 0 14px rgba(255, 255, 255, 0.22);
  }

  /* 顶部光带，与真实底栏的 ::before 同一条渐变 */
  .preview__bar::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    background: linear-gradient(180deg, var(--p-shine), rgba(255, 255, 255, 0) 48%);
  }

  .preview__bar.is-frost {
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
  }

  .preview__bar.is-frost::before {
    display: none;
  }

  .preview__item {
    position: relative;
    display: block;
    width: var(--p-size);
    height: var(--p-size);
    border-radius: var(--p-icon-radius);
    border: 1px solid rgba(0, 0, 0, 0.06);
    background: #fff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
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

  .field__text {
    flex: 1;
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .field__label {
    flex: 0 0 108px;
    font-size: 13.5px;
  }

  .field__text .field__label {
    flex: none;
  }

  .field__hint {
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.5;
  }

  .field__ctl {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .field__ctl.is-end {
    flex: 0 0 auto;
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

  .unit {
    color: var(--ut-ink-dim);
    font-size: 12px;
  }

  .text {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--ut-line);
    border-radius: 10px;
    background: var(--ut-fill);
    font-size: 13px;
    outline: none;
  }

  .text:focus {
    border-color: var(--ut-accent-line);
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
