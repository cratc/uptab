<script setup>
import { computed } from 'vue'
import { iconPaths } from '../data/categoryIcons.js'

/**
 * 一个分类图标。
 *
 * 只按 id 去图标表里取路径来画，**认不出的 id 自动退回兜底图标** ——
 * 所以后端存了什么脏值都不会画出空白。颜色一律走 `currentColor`，
 * 侧栏激活态、弹窗预览各自给 color 就行，这里不管配色。
 *
 * 尺寸同时写死在内联 style 里：页面里有一层全域 CSS 会把 `svg` 压成 16px，
 * 光靠 width/height 属性顶不住（实测属性 22、计算值 16）。内联样式才盖得住。
 */
const props = defineProps({
  icon: { type: String, default: '' },
  size: { type: Number, default: 24 },
  stroke: { type: Number, default: 1.6 },
})

const paths = computed(() => iconPaths(props.icon))
const box = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }))
</script>

<template>
  <svg
    :width="size"
    :height="size"
    :style="box"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="(d, i) in paths" :key="i" :d="d" />
  </svg>
</template>
