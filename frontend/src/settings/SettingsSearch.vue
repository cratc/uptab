<script setup>
import { computed,ref } from 'vue'
import { findSettings,SECTIONS } from './definitions.js'
const props=defineProps({ entries:Array }),emit=defineEmits(['select'])
const query=ref(''),results=computed(()=>findSettings(query.value,props.entries))
</script>
<template><div class="settings-search"><input v-model="query" type="search" placeholder="搜索设置、字段或操作" aria-label="搜索设置" @keydown.enter.prevent="results[0] && emit('select',results[0])" @keydown.escape.stop="query=''">
<div v-if="query" class="settings-results" aria-live="polite"><p>{{ results.length ? results.length+' 个结果' : '没有匹配的设置' }}</p><button v-for="f in results" :key="f.key" type="button" @click="emit('select',f)"><strong>{{ f.label }}</strong><small>{{ SECTIONS.find(s=>s.id===f.section)?.label }}</small></button></div></div></template>
<style scoped>.settings-search{padding:16px 14px 8px}.settings-search input{width:100%;padding:10px;border:1px solid var(--ut-line);border-radius:10px;background:var(--ut-fill);color:var(--ut-ink);font-size:13px}.settings-search input:focus-visible{outline:2px solid var(--ut-accent);outline-offset:2px}.settings-results{max-height:240px;overflow:auto;padding-top:8px}.settings-results p{font-size:11px;color:var(--ut-ink-dim)}.settings-results button{display:grid;gap:4px;text-align:left;width:100%;padding:10px;border-radius:8px;color:var(--ut-ink);min-height:44px}.settings-results button:hover,.settings-results button:focus-visible{background:var(--ut-fill-3)}strong{font-size:12px;font-weight:500}small{font-size:10px;color:var(--ut-ink-dim)}</style>
