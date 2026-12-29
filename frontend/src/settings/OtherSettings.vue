<script setup>
import { computed } from 'vue'
import { state, setSetting } from '../store.js'

/**
 * 其它设置。
 *
 * 原本只有「循环翻页」一项，本轮按用户给的清单补齐六项。
 * 注意：截图里还有主题色、右上角功能区自动隐藏、侧边菜单名称默认显示、
 * 鼠标滚动切换分组、强制接管新标签页 —— 用户明确说「没说的选项不做」，
 * 这里一个都没加，别照着截图往回补。
 */
const s = state.settings

/** 设置还没回来时这几个键是 undefined，按下述默认值显示，免得一开面板开关先闪一下。 */
const menuHidden = computed(() => !!s.menu_hidden)
const pageCycle = computed(() => s.page_cycle !== false)
const addButton = computed(() => s.add_button !== false)
const newTab = computed(() => s.open_new_tab !== false)
const rememberScroll = computed(() => s.remember_scroll !== false)

/** 位置只认 left / right，脏值一律当右边（默认）。 */
const menuPos = computed(() => (s.menu_pos === 'left' ? 'left' : 'right'))

function toggle(key, value) {
  setSetting(key, !value)
}
</script>

<template>
  <div class="other">
    <button @click="state.helpOpen=true">重新打开使用帮助</button><h3 class="group">主题与极简</h3><label>主题 <select aria-label="主题" :value="s.theme" @change="setSetting('theme',$event.target.value)"><option value="light">浅色</option><option value="dark">深色</option><option value="system">跟随系统</option></select></label><button @click="setSetting('minimal',!s.minimal)">{{ s.minimal?'退出极简':'进入极简' }}</button>
    <h3 class="group">页面</h3>

    <div class="field" data-setting-key="menu_hidden">
      <label class="field__label">隐藏侧边菜单</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': menuHidden }"
          type="button"
          :aria-pressed="menuHidden"
          @click="toggle('menu_hidden', menuHidden)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="page_cycle">
      <label class="field__label">页面循环滚动</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': pageCycle }"
          type="button"
          :aria-pressed="pageCycle"
          @click="toggle('page_cycle', pageCycle)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="add_button">
      <label class="field__label">新增图标按钮</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': addButton }"
          type="button"
          :aria-pressed="addButton"
          @click="toggle('add_button', addButton)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="menu_pos">
      <label class="field__label">页面菜单位置</label>
      <div class="field__ctl is-end">
        <div class="seg">
          <button
            class="seg__item"
            :class="{ 'is-on': menuPos === 'left' }"
            type="button"
            @click="setSetting('menu_pos', 'left')"
          >
            左边
          </button>
          <button
            class="seg__item"
            :class="{ 'is-on': menuPos === 'right' }"
            type="button"
            @click="setSetting('menu_pos', 'right')"
          >
            右边
          </button>
        </div>
      </div>
    </div>

    <div class="field" data-setting-key="open_new_tab">
      <label class="field__label">始终新页面打开</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': newTab }"
          type="button"
          :aria-pressed="newTab"
          @click="toggle('open_new_tab', newTab)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <div class="field" data-setting-key="remember_scroll">
      <label class="field__label">刷新记住页面滚动</label>
      <div class="field__ctl is-end">
        <button
          class="switch"
          :class="{ 'is-on': rememberScroll }"
          type="button"
          :aria-pressed="rememberScroll"
          @click="toggle('remember_scroll', rememberScroll)"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <p class="tip">
      「侧边菜单」是屏幕那一侧的竖排页签。打开自动隐藏后它平时收着，
      鼠标划到屏幕对应一侧就滑出来，移开自动收回 —— 划出来的时候照常能点、
      能右键、能新建页签（页签上那个「＋」就在里面），不是把功能拿掉。
      「页面循环滚动」是滚到最后一页还能继续时回到第一页。
      「始终新页面打开」关掉后，点图标就在当前标签页跳转。
      「刷新记住页面滚动」按页签各记一份滚动位置，刷新后连上次看的是哪一页一起恢复。
    </p>
  </div>
</template>

<style scoped>
  .other {
    padding: 4px 2px 24px;
  }

  .group {
    margin: 8px 0 10px;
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

  /* 最长的标签是「刷新记住页面滚动」8 个字，留够别折行 */
  .field__label {
    flex: 0 0 124px;
    font-size: 13.5px;
  }

  .field__ctl.is-end {
    flex: 1;
    display: flex;
    justify-content: flex-end;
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

  /* 页面菜单位置：左 / 右 二选一 */
  .seg {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 999px;
    background: var(--ut-fill-press);
  }

  .seg__item {
    min-width: 56px;
    padding: 5px 12px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .seg__item:hover {
    color: var(--ut-ink);
  }

  .seg__item.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .tip {
    margin: 14px 2px 0;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.7;
  }
</style>
