<script setup>
import { computed } from 'vue'
import baidu from '../assets/engines/baidu.svg'
import google from '../assets/engines/google.svg'
import bing from '../assets/engines/bing.svg'

const props = defineProps({ engine: { type: Object, default: null } })
const icons = { baidu, google, bing }
// 自定义引擎即便与内置 id 重名，也不冒用品牌标识。
const source = computed(() => !props.engine?.custom && icons[props.engine?.id])
</script>

<template>
  <span class="engine-icon" :class="{ 'is-generic': !source }" aria-hidden="true">
    <img v-if="source" :src="source" alt="" draggable="false">
    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  </span>
</template>

<style scoped>
.engine-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: var(--engine-icon-size, 24px);
  height: var(--engine-icon-size, 24px);
  padding: calc(var(--engine-icon-size, 24px) * .18);
  border-radius: calc(var(--engine-icon-size, 24px) * .29);
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .04);
}
.engine-icon img, .engine-icon svg { display: block; min-width: 0; min-height: 0; width: 100%; height: 100%; object-fit: contain; }
.engine-icon.is-generic { background: var(--ut-accent-weak); color: var(--ut-accent); box-shadow: none; }
</style>
