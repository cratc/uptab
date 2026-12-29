<script setup>
import { config as appConfig } from '../api.js'
import { clearHistory } from '../search/history.js'
import { draftIdentity } from '../data/draftStore.js'
import { state, setSetting, resetSearchSettings } from '../store.js'

/**
 * 搜索框设置。改哪一项，桌面上那条搜索框当次就变；存库走 store 的防抖。
 *
 * 单位口径（与「图标设置」同一套习惯，参考截图里没写单位，按下面这么定）：
 * - 框体圆角 / 框体高度 / 框体长度 = px
 * - 不透明度 = 搜索框整体的 opacity，0-100%
 * - 毛玻璃 = 搜索框背板的背景模糊强度，0-100%，100% 对应 blur(20px)
 */
const s = state.settings

const APPEARANCE = [
  { key: 'search_radius', label: '框体圆角', min: 0, max: 25 },
  { key: 'search_height', label: '框体高度', min: 38, max: 60 },
  { key: 'search_width', label: '框体长度', min: 400, max: 1200 },
  { key: 'search_opacity', label: '不透明度', min: 0, max: 100 },
  { key: 'search_blur', label: '毛玻璃', min: 0, max: 100 },
]

function clamp(value, min, max) {
  const n = Number(value)

  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min))
}

function setRange(key, value, min, max) {
  setSetting(key, clamp(value, min, max))
}
</script>

<template>
  <div class="search-settings">
    <label><input type="checkbox" :checked="s.search_history!==false" @change="setSetting('search_history',$event.target.checked)">保存本地搜索历史</label><button @click="clearHistory(draftIdentity(state.user))">清空本身份历史</button><label v-if="appConfig.searchServices?.suggest"><input type="checkbox" :checked="s.search_suggest" @change="setSetting('search_suggest',$event.target.checked)">启用 Bing 在线联想（输入将发送给 Bing）</label><label v-if="appConfig.searchServices?.translate"><input type="checkbox" :checked="s.search_translate" @change="setSetting('search_translate',$event.target.checked)">显示 Bing 快捷翻译</label>
    <p>快捷键：/ 或 Ctrl+K；拼音 / 首拼搜索中文收藏。算式在本机计算。</p>
    <h3 class="group">搜索框外观</h3>

    <div v-for="item in APPEARANCE" :key="item.key" class="field" :data-setting-key="item.key">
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

    <label><input type="checkbox" :checked="s.search_history!==false" @change="setSetting('search_history',$event.target.checked)">保存本地搜索历史</label><button @click="clearHistory(draftIdentity(state.user))">清空本身份历史</button><label v-if="appConfig.searchServices?.suggest"><input type="checkbox" :checked="s.search_suggest" @change="setSetting('search_suggest',$event.target.checked)">启用 Bing 在线联想（输入将发送给 Bing）</label><label v-if="appConfig.searchServices?.translate"><input type="checkbox" :checked="s.search_translate" @change="setSetting('search_translate',$event.target.checked)">显示 Bing 快捷翻译</label>
    <p>快捷键：/ 或 Ctrl+K；拼音 / 首拼搜索中文收藏。算式在本机计算。</p>
    <h3 class="group">其它配置</h3>

    <div class="field" data-setting-key="search_dark_follow">
      <label class="field__label">搜索框跟随深色模式</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.search_dark_follow }"
          type="button"
          :aria-pressed="!!s.search_dark_follow"
          @click="setSetting('search_dark_follow', !s.search_dark_follow)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <p class="hint">
      开启后搜索框跟随深色主题；关闭时保留浅色毛玻璃。文字会按背景校正以保持可读。
    </p>

    <div class="field" data-setting-key="search_text">
      <label class="field__label">搜索框文字颜色</label>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            type="button"
            :class="{ 'is-on': s.search_text === 'dark' }"
            @click="setSetting('search_text', 'dark')"
          >
            深色
          </button>
          <button
            type="button"
            :class="{ 'is-on': s.search_text !== 'dark' }"
            @click="setSetting('search_text', 'light')"
          >
            浅色
          </button>
        </div>
      </div>
    </div>

    <div class="field" data-setting-key="search_visible">
      <label class="field__label">显示搜索框</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.search_visible }"
          type="button"
          :aria-pressed="!!s.search_visible"
          @click="setSetting('search_visible', !s.search_visible)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .search-settings {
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

  /* 这一页有个 10 个字的长标签（搜索框跟随深色模式），108px 会折行，放宽到 140。 */
  .field__label {
    flex: 0 0 140px;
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

  /* 提示小字缩进到跟 label 对齐（140px label + 16px gap）。 */
  .hint {
    margin: -4px 0 2px;
    padding-left: 156px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--ut-line);
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.6;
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
