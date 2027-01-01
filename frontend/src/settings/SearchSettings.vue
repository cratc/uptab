<script setup>
import { config as appConfig } from '../api.js'
import { clearHistory } from '../search/history.js'
import { draftIdentity } from '../data/draftStore.js'
import { state, setSetting } from '../store.js'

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

    <h3 class="group">搜索体验</h3>
    <div class="field" data-setting-key="search_history">
      <div class="field__text"><span class="field__label">保存搜索历史</span><small class="field__hint">仅保存在当前浏览器，可随时清空。</small></div>
      <div class="field__ctl is-end"><button class="switch" type="button" :class="{'is-on':s.search_history!==false}" :aria-pressed="s.search_history!==false" @click="setSetting('search_history',s.search_history===false)"><span class="switch__dot" /></button></div>
    </div>
    <div class="settings-actions"><button class="settings-button" type="button" @click="clearHistory(draftIdentity(state.user))">清空搜索历史</button></div>
    <div v-if="appConfig.searchServices?.suggest" class="field" data-setting-key="search_suggest">
      <div class="field__text"><span class="field__label">Bing 在线联想</span><small class="field__hint">开启后，输入内容将发送给 Bing 获取建议。</small></div>
      <div class="field__ctl is-end"><button class="switch" type="button" :class="{'is-on':s.search_suggest}" :aria-pressed="!!s.search_suggest" @click="setSetting('search_suggest',!s.search_suggest)"><span class="switch__dot" /></button></div>
    </div>
    <div v-if="appConfig.searchServices?.translate" class="field" data-setting-key="search_translate">
      <label class="field__label">Bing 快捷翻译</label>
      <div class="field__ctl is-end"><button class="switch" type="button" :class="{'is-on':s.search_translate}" :aria-pressed="!!s.search_translate" @click="setSetting('search_translate',!s.search_translate)"><span class="switch__dot" /></button></div>
    </div>
    <p class="settings-note">按 / 或 Ctrl+K 开始搜索，支持拼音和首字母查找中文书签。输入算式可直接计算。</p>
    <h3 class="group">显示与主题</h3>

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
