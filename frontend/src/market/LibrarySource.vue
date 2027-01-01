<script setup>
import { computed, ref, watch } from 'vue'
import { state, checkLibrarySource, closeLibrarySource, applyLibrarySource } from '../store.js'

const selected = ref([])
const view = computed(() => state.librarySource)
const fields = [['title', '名称'], ['url', '网址'], ['icon', '图标地址'], ['desc', '描述']]
const value = (item, field) => String((field === 'desc' ? item?.payload?.desc ?? item?.desc : item?.[field]) || '')
const differences = computed(() => fields.map(([key, label]) => ({ key, label, before: value(view.value?.current, key), after: value(view.value?.site, key) })).filter(row => row.before !== row.after))
watch(() => view.value?.site, () => { selected.value = [] })
watch(() => state.user?.id || 0, () => { if (view.value) closeLibrarySource() })
function retry() { const item = [...state.items, ...state.dock].find(row => Number(row.id) === Number(view.value?.itemId)); if (item) checkLibrarySource(item) }
</script>

<template>
  <div v-if="view" class="source-mask" @click.self="closeLibrarySource">
    <section v-dialog-focus="closeLibrarySource" class="source-panel" role="dialog" aria-modal="true" aria-labelledby="library-source-title" :aria-busy="view.loading || view.saving">
      <header><div><small>网站仓库来源</small><h2 id="library-source-title">检查来源更新</h2></div><button type="button" aria-label="关闭来源更新" :disabled="view.saving" @click="closeLibrarySource">✕</button></header>
      <p>桌面书签是你的独立副本。选择需要的字段后确认更新，其余内容保留。</p>
      <p v-if="view.loading" role="status">正在读取主站最新内容…</p>
      <div v-if="view.error" class="source-error" role="alert"><p>{{ view.error }}</p><button v-if="!view.saving" type="button" @click="retry">重新检查</button></div>
      <template v-if="view.site && !view.loading">
        <a v-if="view.site.detail_url" :href="view.site.detail_url" target="_blank" rel="noopener noreferrer">查看主站详情 ↗</a>
        <p v-if="!differences.length" role="status">这条书签与主站来源一致。</p>
        <div v-else class="source-fields">
          <label v-for="row in differences" :key="row.key" class="source-field">
            <span class="source-label"><input v-model="selected" type="checkbox" :value="row.key" :disabled="view.saving">更新{{ row.label }}</span>
            <span class="source-values"><span><small>当前内容</small><span>{{ row.before || '（空）' }}</span></span><span><small>主站内容</small><span>{{ row.after || '（空）' }}</span></span></span>
          </label>
        </div>
      </template>
      <footer><button type="button" :disabled="view.saving" @click="closeLibrarySource">关闭</button><button v-if="differences.length" class="primary" type="button" :disabled="!selected.length || view.loading || view.saving" @click="applyLibrarySource(selected)">{{ view.saving ? '正在更新…' : `更新选中的 ${selected.length} 项` }}</button></footer>
    </section>
  </div>
</template>

<style scoped>
.source-mask{position:fixed;inset:0;z-index:115;background:var(--ut-scrim);backdrop-filter:blur(12px);display:grid;place-items:center;padding:16px}.source-panel{width:min(660px,100%);max-height:90dvh;overflow:auto;border:1px solid var(--ut-line);border-radius:24px;padding:26px;background:var(--ut-panel-solid);color:var(--ut-ink);box-shadow:var(--ut-shadow-lg)}header,footer{display:flex;gap:12px;justify-content:space-between;align-items:center}h2{font-size:22px;margin:6px 0 0}p{font-size:13px;line-height:1.7;color:var(--ut-ink-dim)}small{font-size:11px;color:var(--ut-ink-dim)}a{font-size:13px;color:var(--ut-accent)}button{padding:10px 14px;min-height:44px;border-radius:10px;background:var(--ut-fill);color:var(--ut-ink)}button:disabled{opacity:.5}.primary{background:var(--ut-accent);color:var(--ut-ink-on-accent)}.source-error{padding:12px;border-radius:12px;background:var(--ut-fill)}.source-error p{margin-top:0}.source-fields{margin-top:16px;display:grid;gap:12px}.source-field{display:grid;gap:10px;padding:14px;border:1px solid var(--ut-line);border-radius:12px}.source-label{display:flex;align-items:center;gap:8px;font-size:13px}.source-values{display:grid;grid-template-columns:1fr 1fr;gap:16px}.source-values>span{display:grid;gap:6px;min-width:0}.source-values>span>span{font-size:12px;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap;max-height:8em;overflow:auto}footer{margin-top:22px;justify-content:flex-end;flex-wrap:wrap}@media(max-width:500px){.source-panel{padding:20px}.source-values{grid-template-columns:1fr}}
</style>
