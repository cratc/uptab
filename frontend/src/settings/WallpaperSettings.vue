<script setup>
import { computed } from 'vue'
import SettingsIcon from './SettingsIcon.vue'
import {
  state,
  setSetting,
  clearWallpaper,
  openMarket,
  closeSettings,
  askConfirm,
  shuffleWallpaper,
  clearCustomWallpapers,
  resetWallpaperSettings,
  resolveWallpaperUrl,
} from '../store.js'

/**
 * 壁纸设置。
 *
 * 「壁纸表现」调的是铺上去之后的样子（亮度 / 模糊 / 遮罩暗度），
 * 「其它设置」管换壁纸的节奏。
 *
 * 本机图片与主动同步的账号图片分别存储，清理操作只针对本机图片。
 */
const s = state.settings

const AUTO_OPTIONS = [
  { id: 'never', label: '从不' },
  { id: 'load', label: '每次打开' },
  { id: 'hour', label: '每小时' },
  { id: 'day', label: '每天' },
]

// settings.wallpaper 可能是 `local:<id>`，预览要拿解析后的真实地址，不然图是裂的
const current = computed(() => resolveWallpaperUrl(s.wallpaper))
const currentItem = computed(() => {
  const reference = s.wallpaper
  return state.wallpapers.find(one => (one.ref || one.url) === reference)
    || state.customWallpapers.find(one => `local:${one.id}` === reference)
    || state.accountWallpapers.find(one => one.ref === reference)
})
const currentTitle = computed(() => current.value ? currentItem.value?.title || currentItem.value?.name || '自选壁纸' : '默认渐变背景')
const currentSource = computed(() => {
  if (!current.value) return '柔和的渐变，让桌面保持轻盈。'
  if (String(s.wallpaper).startsWith('builtin:')) return '内置壁纸 · 居中铺满桌面'
  if (String(s.wallpaper).startsWith('local:')) return '本机图片 · 保存在当前浏览器'
  if (currentItem.value?.source === 'account') return '账号图片 · 已主动同步'
  return '自选壁纸 · 居中铺满桌面'
})

const usedText = computed(() => {
  const total = state.customWallpapers.reduce((sum, one) => sum + (Number(one.size) || 0), 0)

  return `${(total / 1024 / 1024).toFixed(1)} MB`
})

function num(value, fallback) {
  const n = Number(value)

  return Number.isFinite(n) ? n : fallback
}

function setRange(key, value, min, max) {
  setSetting(key, Math.min(max, Math.max(min, num(value, min))))
}

function gotoMarket() {
  closeSettings()
  openMarket('wallpaper')
}

function askClearLocal() {
  askConfirm({
    title: '清空本地壁纸',
    text: '把存在这台设备上的自定义壁纸全部删掉。公共图库不受影响。',
    detail: `当前 ${state.customWallpapers.length} 张`,
    okText: '全部清空',
    danger: true,
    onOk: () => clearCustomWallpapers(),
  })
}
</script>

<template>
  <div class="wp">
    <h3 data-setting-key="wallpaper" tabindex="-1" class="group">当前壁纸</h3>

    <div class="current-wallpaper">
      <div class="shot" :class="{ 'is-empty': !current }">
        <img v-if="current" :src="current" :alt="currentTitle">
        <div v-else class="shot__empty">
          <span class="shot__clock" aria-hidden="true">09:41</span>
          <span>从喜欢的色彩开始</span>
        </div>
      </div>
      <div class="shot__caption">
        <span class="shot__icon"><SettingsIcon name="wallpaper" /></span>
        <div class="shot__info"><strong>{{ currentTitle }}</strong><span>{{ currentSource }}</span></div>
        <span class="shot__badge">正在使用</span>
      </div>
    </div>

    <div class="acts">
      <button class="primary" type="button" @click="gotoMarket">打开壁纸库</button>
      <button class="ghost" type="button" @click="shuffleWallpaper">换一张</button>
      <button class="ghost reset-wallpaper" type="button" :disabled="!current" @click="clearWallpaper">恢复默认背景</button>
    </div>

    <h3 class="group">壁纸表现</h3>

    <div class="field" data-setting-key="wallpaper_bright">
      <label class="field__label">亮度</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="0"
          max="100"
          step="1"
          :value="s.wallpaper_bright"
          @input="setRange('wallpaper_bright', $event.target.value, 0, 100)"
        >
        <input
          class="num"
          type="number"
          min="0"
          max="100"
          :value="s.wallpaper_bright"
          @change="setRange('wallpaper_bright', $event.target.value, 0, 100)"
        >
        <span class="unit">%</span>
      </div>
    </div>

    <div class="field" data-setting-key="wallpaper_blur">
      <label class="field__label">模糊</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="0"
          max="40"
          step="1"
          :value="s.wallpaper_blur"
          @input="setRange('wallpaper_blur', $event.target.value, 0, 40)"
        >
        <input
          class="num"
          type="number"
          min="0"
          max="40"
          :value="s.wallpaper_blur"
          @change="setRange('wallpaper_blur', $event.target.value, 0, 40)"
        >
        <span class="unit">px</span>
      </div>
    </div>

    <div class="field" data-setting-key="wallpaper_dim">
      <label class="field__label">遮罩暗度</label>
      <div class="field__ctl">
        <input
          class="range"
          type="range"
          min="0"
          max="80"
          step="5"
          :disabled="!current"
          :value="s.wallpaper_dim"
          @input="setRange('wallpaper_dim', $event.target.value, 0, 80)"
        >
        <input
          class="num"
          type="number"
          min="0"
          max="80"
          step="5"
          :disabled="!current"
          :value="s.wallpaper_dim"
          @change="setRange('wallpaper_dim', $event.target.value, 0, 80)"
        >
        <span class="unit">%</span>
      </div>
    </div>

    <div class="field" data-setting-key="wallpaper_dark_dim">
      <label class="field__label">深色模式自动压暗</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.wallpaper_dark_dim }"
          type="button"
          :aria-pressed="!!s.wallpaper_dark_dim"
          @click="setSetting('wallpaper_dark_dim', !s.wallpaper_dark_dim)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <p class="hint">
      使用深色主题时自动降低壁纸亮度，让桌面内容更清晰。
    </p>

    <h3 class="group">其他设置</h3>

    <div class="field" data-setting-key="wall_auto_switch">
      <label class="field__label">自动随机切换</label>
      <div class="field__ctl is-end">
        <div class="pick">
          <select
            class="select"
            :value="s.wall_auto_switch || 'never'"
            @change="setSetting('wall_auto_switch', $event.target.value)"
          >
            <option v-for="one in AUTO_OPTIONS" :key="one.id" :value="one.id">{{ one.label }}</option>
          </select>
          <span class="pick__caret" aria-hidden="true">▾</span>
        </div>
      </div>
    </div>

    <div class="field" data-setting-key="wall_oneclick">
      <label class="field__label">一键换壁纸</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.wall_oneclick }"
          type="button"
          :aria-pressed="!!s.wall_oneclick"
          @click="setSetting('wall_oneclick', !s.wall_oneclick)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <p class="hint">
      打开后，桌面空白处右键的菜单里会多一项「换一张壁纸」。
    </p>

    <div class="field" data-setting-key="wall_hold_visible">
      <label class="field__label">标签页在前台时不自动切换</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': s.wall_hold_visible !== false }"
          type="button"
          :aria-pressed="s.wall_hold_visible !== false"
          @click="setSetting('wall_hold_visible', s.wall_hold_visible === false)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <h3 class="group">图片与存储</h3>

    <div class="field local-storage" data-setting-key="length">
      <label class="field__label">自定义壁纸存储</label>
      <div class="field__ctl is-end">
        <span class="store">
          {{ state.customWallpapers.length }} 张 · {{ usedText }}
        </span>
        <button
          class="mini"
          type="button"
          :disabled="!state.customWallpapers.length"
          @click="askClearLocal"
        >
          清空
        </button>
      </div>
    </div>

    <div class="storage-note">
      <SettingsIcon name="data" />
      <p>本机图片只保存在当前浏览器，清理浏览器数据后会丢失。{{ state.user ? '在壁纸库选择“同步到账号”，可主动保存到账号。' : '登录后，可在壁纸库主动选择同步到账号。' }}内置壁纸与站点图库不受本机清理影响。</p>
    </div>
  </div>
</template>

<style scoped>
  .wp { padding: 4px 2px 24px; }
  .current-wallpaper { margin-top: 14px; overflow: hidden; border: 1px solid var(--ut-line); border-radius: 16px; background: var(--ut-glass-thin); }
  .shot { position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: var(--ut-wallpaper-default); }
  .shot img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .shot__empty { display: flex; height: 100%; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #fff; text-shadow: 0 2px 12px #0002; font-size: 12px; }
  .shot__clock { font-size: clamp(34px, 6vw, 62px); line-height: 1; font-weight: 500; letter-spacing: -.055em; font-variant-numeric: tabular-nums; }
  .shot__caption { display: flex; align-items: center; gap: 11px; min-height: 74px; padding: 14px 16px; border-top: 1px solid var(--ut-line); }
  .shot__icon { display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; border-radius: 10px; color: var(--ut-accent); background: var(--ut-accent-weak); }
  .shot__icon svg { width: 19px; height: 19px; }
  .shot__info { display: grid; gap: 5px; min-width: 0; flex: 1; }
  .shot__info strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ut-ink); font-size: 13px; font-weight: 600; }
  .shot__info > span { color: var(--ut-ink-dim); font-size: 11px; line-height: 1.5; }
  .shot__badge { flex: 0 0 auto; padding: 4px 8px; border-radius: 6px; color: var(--ut-accent); background: var(--ut-accent-weak); font-size: 10px; line-height: 1.5; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .acts .reset-wallpaper { margin-left: auto; }
  .store { color: var(--ut-ink-dim); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .storage-note { display: flex; gap: 10px; margin-top: 14px; padding: 14px; border: 1px solid var(--ut-line); border-radius: 12px; background: var(--ut-fill-3); }
  .storage-note > svg { flex: 0 0 17px; width: 17px; height: 17px; margin-top: 2px; color: var(--ut-ink-dim); }
  .storage-note p { margin: 0; color: var(--ut-ink-dim); font-size: 12px; line-height: 1.8; }
  @media(max-width:700px) {
    .shot__caption { gap: 9px; padding: 12px; }
    .shot__icon { display: none; }
    .shot__badge { padding: 3px 6px; }
    .acts .reset-wallpaper { margin-left: 0; }
    .local-storage .field__ctl { flex-basis: 100%; justify-content: space-between; }
  }
</style>
