<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { state, addLibrarySite } from '../store.js'
import { api } from '../api.js'

const rawId = new URL(window.location.href).searchParams.get('uptab_site')
const siteId = /^\d+$/.test(rawId || '') && Number.isSafeInteger(Number(rawId)) && Number(rawId) > 0 ? Number(rawId) : 0
const active = ref(!!siteId), site = ref(null), error = ref(''), loading = ref(false), saving = ref(false), needsReview = ref(false), target = ref(0)
const identity = () => Number(state.user?.id || 0)
let owner = null, sequence = 0
const canAdd = computed(() => !needsReview.value && site.value && !site.value.dead && !!site.value.url && state.pages.some(page => Number(page.id) === Number(target.value)))

function clearParameter() {
  const url = new URL(window.location.href)
  url.searchParams.delete('uptab_site')
  window.history.replaceState(window.history.state, '', url)
}
function close() { if (saving.value) return; sequence++; active.value = false; clearParameter() }
async function load() {
  if (!active.value || !siteId || !state.booted || state.booting) return
  const seq = ++sequence
  owner = identity(); loading.value = true; error.value = ''; site.value = null
  target.value = state.pages.some(page => Number(page.id) === Number(state.currentPageId)) ? Number(state.currentPageId) : Number(state.pages[0]?.id || 0)
  try {
    const response = await api.librarySite(siteId)
    if (seq !== sequence || owner !== identity()) return
    if (!response?.site || Number(response.site.site_id) !== siteId) throw new Error('网站信息不完整，请从主站重新打开')
    site.value = response.site
  } catch (reason) { if (seq === sequence) error.value = reason.message || '暂时无法读取这条网站' }
  finally { if (seq === sequence) loading.value = false }
}
async function save() {
  if (!canAdd.value || saving.value || state.busy || owner !== identity()) return
  saving.value = true; error.value = ''
  state.marketPageId = Number(target.value)
  try {
    const saved = await addLibrarySite(site.value)
    if (owner !== identity()) { error.value = '账号已变化，请核对当前桌面后重新添加'; return }
    if (saved) { active.value = false; clearParameter() }
    else { needsReview.value = true; error.value = '请先关闭此面板，查看页面保存提示并核对目标桌面，再决定是否重试添加。' }
  } catch (reason) { needsReview.value = true; error.value = reason.message || '添加结果尚未确认，请关闭面板后核对目标桌面' }
  finally { saving.value = false }
}
watch(() => [state.booted, state.booting], () => { if (state.booted && !state.booting && owner === null) load() }, { immediate: true })
watch(identity, () => { if (owner !== null && owner !== identity()) { sequence++; site.value = null; loading.value = false; error.value = '账号已变化，请重新读取后确认添加' } })
onBeforeUnmount(() => { sequence++ })
</script>

<template>
  <div v-if="active && state.booted" class="intent-mask" @click.self="close">
    <section v-dialog-focus="close" class="intent-panel" role="dialog" aria-modal="true" aria-labelledby="library-intent-title" :aria-busy="loading || saving">
      <header><small>来自主站网站仓库</small><button type="button" aria-label="取消添加网站" :disabled="saving" @click="close">✕</button></header>
      <h2 id="library-intent-title">添加到我的桌面</h2>
      <p v-if="loading" role="status">正在读取网站信息…</p>
      <template v-if="site"><h3>{{ site.title }}</h3><p class="url">{{ site.url }}</p><p v-if="site.desc">{{ site.desc }}</p><p>{{ state.user ? '保存到当前登录账号，创建一份独立书签。' : '游客模式：仅保存在此浏览器。' }}</p><label>添加到<select v-model="target" :disabled="saving"><option v-for="page in state.pages" :key="page.id" :value="Number(page.id)">{{ page.title }}</option></select></label><p v-if="site.dead || !site.url">主站暂时没有提供可用网址，无法添加。</p></template>
      <p v-if="error" role="alert">{{ error }}</p>
      <footer><button type="button" :disabled="saving" @click="close">取消</button><button v-if="error && !site" type="button" :disabled="loading || saving" @click="load">重新读取</button><button class="primary" type="button" :disabled="!canAdd || loading || saving || state.busy" @click="save">{{ saving ? '正在添加…' : '确认添加' }}</button></footer>
    </section>
  </div>
</template>

<style scoped>
.intent-mask{position:fixed;inset:0;z-index:112;background:var(--ut-scrim);backdrop-filter:blur(12px);display:grid;place-items:center;padding:16px}.intent-panel{width:min(480px,100%);max-height:90dvh;overflow:auto;border-radius:24px;padding:28px;background:var(--ut-panel-solid);color:var(--ut-ink);box-shadow:var(--ut-shadow-lg)}header,footer{display:flex;gap:10px;justify-content:space-between;align-items:center}h2{font-size:23px;margin:16px 0}h3{font-size:16px;margin-bottom:8px}p{font-size:13px;line-height:1.7;color:var(--ut-ink-dim)}.url{overflow-wrap:anywhere}small{color:var(--ut-ink-dim)}label{display:grid;gap:8px;font-size:13px;margin:20px 0}select{padding:12px;border:1px solid var(--ut-line);border-radius:10px;background:var(--ut-fill);color:var(--ut-ink);width:100%}button{min-height:44px;padding:10px 14px;border-radius:10px;background:var(--ut-fill);color:var(--ut-ink)}button:disabled{opacity:.5}.primary{background:var(--ut-accent);color:var(--ut-ink-on-accent)}footer{justify-content:flex-end;flex-wrap:wrap;margin-top:20px}
</style>
