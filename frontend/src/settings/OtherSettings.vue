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
    <h3 class="group">主题与模式</h3>
    <div class="field" data-setting-key="theme"><label class="field__label">主题</label><div class="field__ctl is-end"><div class="seg"><button v-for="option in [{value:'light',label:'浅色'},{value:'dark',label:'深色'},{value:'system',label:'跟随系统'}]" :key="option.value" type="button" :class="{'is-on':s.theme===option.value}" @click="setSetting('theme',option.value)">{{ option.label }}</button></div></div></div>
    <div class="field" data-setting-key="minimal"><div class="field__text"><label class="field__label">极简模式</label><small class="field__hint">收起桌面内容，专注时间与搜索。</small></div><div class="field__ctl is-end"><button class="switch" type="button" :class="{'is-on':s.minimal}" :aria-pressed="!!s.minimal" @click="setSetting('minimal',!s.minimal)"><span class="switch__dot" /></button></div></div>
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

    <div class="settings-actions"><button class="settings-button" type="button" @click="state.helpOpen=true">重新打开使用帮助</button></div>
    <p class="settings-note">隐藏侧边菜单后，将鼠标移到屏幕对应一侧即可展开；菜单内仍可切换和管理页签。循环滚动会在最后一页后回到第一页，滚动位置按页签分别记忆。</p>
  </div>
</template>
