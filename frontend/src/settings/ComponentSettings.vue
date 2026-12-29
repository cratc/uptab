<script setup>
import { computed } from 'vue'
import { state,openWidgetSettings,openMarket,closeSettings } from '../store.js'
import { widgets } from '../widgets/index.js'
const rows=computed(()=>state.items.filter(i=>i.kind==='widget'))
function add(){closeSettings();openMarket('widget')}
</script>
<template><div class="component-settings"><p>每枚组件单独保存配置；日历与待办内容在桌面组件中编辑。</p><section v-for="widget in widgets" :key="widget.type" :data-setting-key="'widget:'+widget.type"><h3>{{ widget.label }}</h3><p>{{ widget.desc }}</p><button v-for="row in rows.filter(i=>i.payload?.widget_type===widget.type)" :key="row.id" @click="openWidgetSettings(row.id)">设置「{{ row.title }}」</button><small v-if="!rows.some(i=>i.payload?.widget_type===widget.type)">尚未添加</small></section><button @click="add">打开组件库</button></div></template>
<style scoped>p,small{font-size:13px;color:var(--ut-ink-dim);line-height:1.7}section{padding:16px 0;border-bottom:1px solid var(--ut-line)}h3{margin:0;font-size:15px}button{padding:10px 14px;background:var(--ut-fill);color:var(--ut-ink);border-radius:9px;margin:8px 8px 0 0;min-height:44px}</style>
