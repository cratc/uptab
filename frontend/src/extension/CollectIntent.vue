<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { state, bookmarkCall, loadBookmarks, say } from '../store.js'
import { failureDetails } from '../api.js'
import { validIntent, collectRequest } from './intent.js'
const id = new URL(location.href).searchParams.get('uptab_collect')
const intent = ref(null), error = ref(''), status = ref('editing'), target = ref('desktop:0'), request = ref(null), counts = ref(null)
const identity = () => state.user?.id || 0
let owner = 0, timer = 0
const storageKey = () => `uptab.collect:${identity()}:${id}`
const targets = computed(() => [...state.pages.map(p => ({ value: `desktop:${p.id}`, label: `桌面 · ${p.title}` })), { value: 'library:0', label: '我的书签 · 根目录' }, ...(state.bookmarks?.categories || []).map(c => ({ value: `library:${c.id}`, label: '我的书签 · ' + c.title }))])
const locked = computed(() => ['saving', 'previewing', 'unknown', 'done'].includes(status.value))
const send = (type, extra = {}) => { if (id) window.postMessage({ channel: 'uptab-collect-v1', type, id, ...extra }, location.origin) }
async function receive(event) {
  const m = event.data
  if (!state.booted || event.source !== window || event.origin !== location.origin || m?.channel !== 'uptab-collect-v1' || m.id !== id) return
  if (m.type === 'bridge') { send('ready'); return }
  if (m.type !== 'intent') return
  if (m.error) { error.value = m.error; clearInterval(timer); return }
  if (!validIntent(m, id) || intent.value) return
  intent.value = { id, title: m.title, url: m.url, expires: m.expires }; owner = identity(); clearInterval(timer)
  target.value = targets.value[0]?.value || 'library:0'
  try { const pending = JSON.parse(sessionStorage.getItem(storageKey()) || 'null'); if (pending?.operation_id === id) { request.value = pending; status.value = 'unknown' } } catch { error.value = '本机暂存不可用，请核对当前数据后操作' }
  await loadBookmarks()
}
watch(identity, () => { if (intent.value && owner !== identity()) { intent.value = null; error.value = '账号已变化，请重新从扩展发起收藏'; clearInterval(timer) } })
watch(() => state.booted, ready => { if (ready && id) send('ready') })
function applyResult(result) {
  if (result.status !== 'confirmed' || result.operation_id !== id || !Number.isInteger(result.revision) || !Array.isArray(result.result?.pages) || !Array.isArray(result.result?.items) || !Array.isArray(result.result?.dock)) throw new Error('保存结果尚未确认')
  state.pages = result.result.pages; state.items = result.result.items; state.dock = result.result.dock; state.revision = result.revision; state.bookmarks = null
  counts.value = result.result.counts; status.value = 'done'; sessionStorage.removeItem(storageKey()); send('result', { status: 'confirmed' }); say('收藏结果已确认')
}
async function preview() {
  if (!intent.value || locked.value || !validIntent(intent.value, id) || owner !== identity()) { error.value = '收藏请求已过期，请从扩展重新发起'; return }
  error.value = ''; status.value = 'previewing'
  try {
    const [kind, targetId] = target.value.split(':'), next = collectRequest(intent.value, { kind, id: targetId, pageId: state.pages[0]?.id })
    const result = await bookmarkCall('previewData', next)
    request.value = { ...next, expected_revision: result.revision }; counts.value = result.counts; status.value = 'ready'
  } catch (e) { error.value = e.message; status.value = 'editing' }
}
async function save() {
  if (status.value !== 'ready' || owner !== identity()) return
  if (!validIntent(intent.value, id)) { error.value = '收藏请求已过期，请从扩展重新发起'; status.value = 'editing'; return }
  status.value = 'saving'; error.value = ''
  let sent = false
  try { sessionStorage.setItem(storageKey(), JSON.stringify(request.value)); sent = true; applyResult(await bookmarkCall('commitData', request.value)) }
  catch (e) {
    error.value = e.message; status.value = sent && failureDetails(e).outcome === 'unknown' ? 'unknown' : 'editing'
    if (status.value === 'unknown') send('result', { status: 'unknown' }); else { sessionStorage.removeItem(storageKey()); request.value = null }
  }
}
async function reconcile() {
  if (owner !== identity() || status.value !== 'unknown') return
  try { applyResult(await bookmarkCall('operation', id)); error.value = '' } catch (e) { error.value = `${e.message}。请核对「我的书签」或桌面；不会自动重发。` }
}
function close() {
  if (status.value === 'saving') return
  if (status.value !== 'unknown') send('result', { status: 'cancelled' })
  intent.value = null; error.value = ''; clearInterval(timer)
  const u = new URL(location.href); u.searchParams.delete('uptab_collect'); history.replaceState(null, '', u)
}
onMounted(() => { if (!/^[a-f0-9]{32}$/.test(id || '')) return; window.addEventListener('message', receive); send('ready'); timer = setInterval(() => { if (state.booted) send('ready') }, 750) })
onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('message', receive) })
</script>
<template>
  <div v-if="intent || error" class="collect-mask" @click.self="close"><section class="collect-panel" v-dialog-focus="close" role="dialog" aria-modal="true" aria-label="扩展收藏确认">
    <header><small>从浏览器收藏</small><button aria-label="关闭收藏" :disabled="status==='saving'" @click="close">✕</button></header>
    <h2>{{ status==='done'?'收藏已确认':'保存到你的导航' }}</h2>
    <template v-if="intent"><label>名称<input v-model="intent.title" maxlength="160" :disabled="locked" @input="status='editing'; request=null; counts=null"></label><p class="url">{{ intent.url }}</p>
    <p>{{ state.user?'保存到当前登录账号':'游客模式：仅保存在此浏览器，不上传账号' }}</p>
    <label>收藏位置<select v-model="target" :disabled="locked" @change="status='editing'; request=null"><option v-for="t in targets" :key="t.value" :value="t.value">{{ t.label }}</option></select></label>
    <p v-if="counts">新增 {{ (counts.items||0)+(counts.userlib||0) }} 条；跳过重复 {{ counts.skipped||0 }} 条。</p></template>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="status==='unknown'">保存结果未知，先查询回执。刷新后可继续核对。</p>
    <footer><button v-if="['editing','ready'].includes(status)" @click="preview">预览收藏</button><button v-if="status==='ready'" class="primary" @click="save">确认保存</button><button v-if="status==='unknown'" class="primary" @click="reconcile">查询保存回执</button><button :disabled="status==='saving'" @click="close">{{ status==='done'?'完成':'关闭' }}</button></footer>
    <p v-if="status==='saving' || status==='previewing'" role="status">正在{{ status==='saving'?'保存':'预览' }}…</p>
  </section></div>
</template>
<style scoped>
.collect-mask{position:fixed;inset:0;z-index:110;background:var(--ut-scrim);backdrop-filter:blur(12px);display:grid;place-items:center;padding:16px}.collect-panel{width:min(500px,100%);max-height:90dvh;overflow:auto;border-radius:24px;padding:28px;background:var(--ut-panel-solid);color:var(--ut-ink);box-shadow:var(--ut-shadow-lg)}header,footer{display:flex;gap:10px;justify-content:space-between;align-items:center}h2{font-size:23px;margin:16px 0}label{display:grid;gap:8px;margin:16px 0;font-size:13px}input,select{width:100%;min-width:0;padding:12px;border:1px solid var(--ut-line);border-radius:10px;background:var(--ut-fill);color:var(--ut-ink)}p{font-size:13px;line-height:1.6}.url{overflow-wrap:anywhere;color:var(--ut-ink-dim)}button{padding:10px 14px;border-radius:10px;background:var(--ut-fill);color:var(--ut-ink);min-height:44px}.primary{background:var(--ut-primary);color:#fff}button:disabled{opacity:.5}footer{justify-content:flex-end;flex-wrap:wrap}
</style>
