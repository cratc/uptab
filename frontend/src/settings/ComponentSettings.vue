<script setup>
import { computed } from 'vue'
import { state,openWidgetSettings,openMarket,closeSettings } from '../store.js'
import { widgets } from '../widgets/index.js'
const rows=computed(()=>state.items.filter(i=>i.kind==='widget'))
function add(){closeSettings();openMarket('widget')}
</script>
<template>
  <div class="component-settings">
    <div class="component-settings__intro"><p>每个组件都有独立配置，日历与待办内容可直接在桌面编辑。</p><button class="settings-button primary" type="button" @click="add">打开组件库</button></div>
    <div class="component-grid">
      <section v-for="widget in widgets" :key="widget.type" :data-setting-key="'widget:'+widget.type">
        <header><h3>{{ widget.label }}</h3><small :class="{'is-added':rows.some(i=>i.payload?.widget_type===widget.type)}">{{ rows.filter(i=>i.payload?.widget_type===widget.type).length ? '已添加 '+rows.filter(i=>i.payload?.widget_type===widget.type).length+' 个' : '未添加' }}</small></header>
        <p>{{ widget.desc }}</p>
        <div v-if="rows.some(i=>i.payload?.widget_type===widget.type)" class="settings-actions"><button v-for="row in rows.filter(i=>i.payload?.widget_type===widget.type)" :key="row.id" class="settings-button" type="button" @click="openWidgetSettings(row.id)">设置「{{ row.title }}」</button></div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.component-settings__intro { display:flex; align-items:center; gap:20px; margin-bottom:20px; }
.component-settings__intro p { flex:1; margin:0; }
p { font-size:13px; color:var(--ut-ink-dim); line-height:1.8; }
.component-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
section { padding:18px; border:1px solid var(--ut-line); border-radius:14px; background:var(--ut-glass-thin); }
section p { margin:10px 0 0; font-size:12px; }
header { display:flex; align-items:center; justify-content:space-between; gap:8px; }
h3 { margin:0; font-size:14px; font-weight:600; }
small { flex-shrink:0; font-size:10px; color:var(--ut-ink-dim); padding:3px 6px; border-radius:6px; background:var(--ut-fill); }
small.is-added { color:var(--ut-accent); background:var(--ut-accent-weak); }
@media(max-width:900px) { .component-grid { grid-template-columns:minmax(0,1fr); } .component-settings__intro { align-items:flex-start; flex-direction:column; gap:12px; } }
</style>
