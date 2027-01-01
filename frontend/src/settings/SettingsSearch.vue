<script setup>
import { computed,ref } from 'vue'
import { findSettings,SECTIONS } from './definitions.js'
const props=defineProps({ entries:Array }),emit=defineEmits(['select'])
const query=ref(''),results=computed(()=>findSettings(query.value,props.entries))
</script>
<template>
  <div class="settings-search">
    <div class="settings-search__box">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg>
      <input v-model="query" type="search" placeholder="搜索设置" aria-label="搜索设置" @keydown.enter.prevent="results[0] && emit('select',results[0])" @keydown.escape.stop="query=''">
    </div>
    <div v-if="query" class="settings-results ut-scroll" aria-live="polite">
      <p>{{ results.length ? results.length+' 个结果' : '没有匹配的设置，试试其他关键词' }}</p>
      <button v-for="f in results" :key="f.key" type="button" @click="emit('select',f)"><strong>{{ f.label }}</strong><small>{{ SECTIONS.find(s=>s.id===f.section)?.label }}</small></button>
    </div>
  </div>
</template>
<style scoped>
.settings-search { padding:16px 18px 4px; }
.settings-search__box { position:relative; }
.settings-search__box svg { position:absolute; width:16px; height:16px; left:11px; top:50%; transform:translateY(-50%); color:var(--ut-ink-dim); pointer-events:none; }
.settings-search input { width:100%; height:38px; padding:8px 10px 8px 34px; border:1px solid var(--ut-line); border-radius:10px; background:var(--ut-glass-thin); color:var(--ut-ink); font-size:12px; }
.settings-search input::placeholder { color:var(--ut-ink-dim); }
.settings-search input:focus-visible { outline:2px solid var(--ut-accent); outline-offset:2px; }
.settings-results { max-height:220px; padding:8px 0; }
.settings-results p { margin:4px 4px 8px; font-size:11px; color:var(--ut-ink-dim); line-height:1.6; }
.settings-results button { display:grid; gap:4px; text-align:left; width:100%; padding:10px; border-radius:8px; color:var(--ut-ink); min-height:44px; }
.settings-results button:hover,.settings-results button:focus-visible { background:var(--ut-accent-weak); }
strong { font-size:12px; font-weight:500; }
small { font-size:11px; color:var(--ut-ink-dim); }
@media(max-width:700px) { .settings-search { padding-inline:24px; } .settings-search input { height:44px; } }
</style>
