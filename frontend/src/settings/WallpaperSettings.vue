<script setup>
import { computed } from 'vue'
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
 * 两个说明：
 * - 「深色模式自动压暗」深色模式还没做，这个值先存着，等它上线自动生效。
 * - 「自定义壁纸存储」是只读一行：自己传的壁纸存在本机浏览器里，不上服务器。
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

    <div class="shot" :class="{ 'is-empty': !current }">
      <img v-if="current" :src="current" alt="">
      <span v-else class="shot__empty">默认渐变背景</span>
    </div>

    <div class="acts">
      <button class="ghost" type="button" @click="gotoMarket">去壁纸库挑一张</button>
      <button class="ghost" type="button" @click="shuffleWallpaper">换一张</button>
      <button class="danger" type="button" :disabled="!current" @click="clearWallpaper">恢复默认背景</button>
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
      深色模式还没做，这个开关先存着，等深色模式上线后自动生效。
    </p>

    <h3 class="group">其它设置</h3>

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

    <div class="field" data-setting-key="length">
      <label class="field__label">自定义壁纸存储</label>
      <div class="field__ctl is-end">
        <span class="store">
          本地存储 · {{ state.customWallpapers.length }} 张 · {{ usedText }}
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

    <p class="hint">
      自己上传的壁纸只存在这台设备的浏览器里（IndexedDB），不会上传到服务器；
      换设备或清浏览器缓存会丢失。公共图库里的图是管理员放在服务器上的。
    </p>
  </div>
</template>

<style scoped>
  .wp {
    padding: 4px 2px 24px;
  }

  .group {
    margin: 8px 0 10px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.16em;
  }

  .group:not(:first-child) {
    margin-top: 26px;
  }

  .shot {
    aspect-ratio: 16 / 9;
    display: grid;
    place-items: center;
    overflow: hidden;
    border: 1px solid var(--ut-line);
    border-radius: 14px;
    /*
     * 预览框在「没设壁纸」时露出来的底 —— 就是桌面那张默认蓝紫渐变，
     * 别让它再显示成另一套颜色。
     */
    background:
      radial-gradient(64% 46% at 10% -10%, rgba(255, 255, 255, 0.46) 0%, rgba(255, 255, 255, 0) 60%),
      radial-gradient(52% 46% at 86% 2%, rgba(194, 160, 255, 0.45) 0%, rgba(194, 160, 255, 0) 64%),
      radial-gradient(66% 58% at 100% 108%, rgba(150, 108, 255, 0.45) 0%, rgba(150, 108, 255, 0) 62%),
      linear-gradient(135deg, #bdd3ff 0%, #cbc9ff 38%, #e0caff 68%, #f0daff 100%);
  }

  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .shot__empty {
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 2px;
    border-bottom: 1px solid var(--ut-line);
  }

  .field__label {
    flex: 0 0 140px;
    font-size: 13.5px;
  }

  .field__ctl {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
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

  .range:disabled {
    opacity: 0.45;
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

  .num:disabled {
    opacity: 0.45;
  }

  .unit {
    width: 20px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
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

  .store {
    color: var(--ut-ink-dim);
    font-size: 12.5px;
  }

  .mini {
    padding: 6px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .mini:hover:not(:disabled) {
    border-color: rgba(255, 59, 48, 0.5);
    color: var(--ut-danger);
  }

  .mini:disabled {
    opacity: 0.45;
    cursor: default;
  }

  /* 提示小字缩进到跟 label 对齐（140px label + 14px gap） */
  .hint {
    margin: 0;
    padding: 8px 0 10px 154px;
    border-bottom: 1px solid var(--ut-line);
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.65;
  }

  .ghost {
    padding: 9px 18px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .ghost:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .danger {
    padding: 9px 18px;
    border-radius: 999px;
    color: var(--ut-danger);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .danger:hover:not(:disabled) {
    background: rgba(224, 131, 111, 0.12);
  }

  .danger:disabled {
    opacity: 0.4;
    cursor: default;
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
