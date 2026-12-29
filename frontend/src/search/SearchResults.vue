<script setup>
import { openLink, selectPage, openFolder, openMarket, state } from '../store.js'
defineProps({ items: Array, active: Number, loading: Boolean })
const emit = defineEmits(['close'])
function locate(item) {
  if (item.sourceLabel === '私有库') { openMarket(); state.marketSection = 'bookmarks' }
  else if (item.zone !== 'dock') { selectPage(item.page_id); if (item.parent_id) openFolder(item.parent_id) }
  emit('close')
}
</script>
<template>
  <div class="personal-results" role="listbox" aria-label="个人书签搜索结果">
    <p v-if="loading" role="status">正在搜索私有书签库…</p>
    <p v-if="!loading && !items.length">没有匹配的个人书签</p>
    <article v-for="(item, i) in items" :id="`personal-result-${i}`" :key="item.key" class="personal-result" :class="{ active: active === i }" role="option" :aria-selected="active === i">
      <button class="result-open" type="button" @click="openLink(item.url); emit('close')"><strong>{{ item.title }}</strong><small>{{ item.url }}</small><small>{{ item.sourceLabel }} · {{ item.location }}</small></button>
      <button class="result-locate" type="button" @click="locate(item)">定位</button>
    </article>
  </div>
</template>
<style scoped>
.personal-results{position:absolute;top:calc(100% + 8px);left:0;right:0;max-height:55vh;overflow:auto;border:1px solid var(--ut-line);border-radius:16px;background:var(--ut-panel,#202b3d);box-shadow:0 18px 60px #0006;padding:8px;color:var(--ut-ink)}.personal-result{display:flex;align-items:center;border-radius:10px;min-width:0}.personal-result.active{background:var(--ut-accent-wash)}.result-open{display:grid;gap:4px;text-align:left;flex:1;min-width:0;padding:12px;background:transparent;color:inherit}.result-open small{color:var(--ut-ink-dim);overflow-wrap:anywhere}.result-locate{padding:12px;color:var(--ut-ink);background:transparent;flex-shrink:0}
</style>
