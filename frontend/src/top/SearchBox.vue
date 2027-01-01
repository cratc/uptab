<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import EngineIcon from '../search/EngineIcon.vue'
import { state, setSetting, say, bookmarkCall, openLink } from '../store.js'
import SearchResults from '../search/SearchResults.vue'
import { createBookmarkIndex, matches } from '../search/index.js'
import { preparePinyin } from '../search/pinyin.js'
import { readHistory, addHistory, clearHistory } from '../search/history.js'
import { draftIdentity } from '../data/draftStore.js'
import { api, config as appConfig } from '../api.js'
import { calculate } from '../search/calculator.js'
import { enabledEngines, buildSearchUrl } from '../data/engines.js'

/**
 * 只搜外部引擎，默认必应。能选哪几个由「设置 → 搜索引擎」决定
 * （内置百度 / Google / Bing + 用户自定义，停用的不出现在下拉里）。
 * 搜自己的书签、共享库不在这一版里，也不接。
 */
const history = ref([]), focused = ref(false), onlineSuggestions=ref([])
const answer=computed(()=>calculate(keyword.value.trim()))
const keyword = ref('')
const personal = ref(false), results = ref([]), active = ref(0), loading = ref(false), input = ref(null)
const index = createBookmarkIndex()
let searchSequence = 0, timer, suggestTimer, suggestionSequence=0
watch([keyword,()=>state.settings.search_suggest],()=>{clearTimeout(suggestTimer);const seq=++suggestionSequence;onlineSuggestions.value=[];if(!state.settings.search_suggest||!appConfig.searchServices?.suggest||personal.value)return;suggestTimer=setTimeout(async()=>{try{const r=await api.suggestions(keyword.value);if(seq===suggestionSequence)onlineSuggestions.value=r.suggestions||[]}catch(e){}},350)})
async function runPersonalSearch() {
  const seq = ++searchSequence, q = keyword.value.trim(), user = state.user?.id || 0
  if (personal.value) await preparePinyin(q)
  index.update(state.items, state.dock, state.pages)
  results.value = personal.value && q ? index.search(q) : []
  if (!personal.value || !q) { loading.value = false; return }
  loading.value = true
  try {
    // Read all matching pages; the visible library's current page does not constrain search.
    let page = 1, totalPages = 1, privateRows = [], categories = []
    do { const res = await bookmarkCall('userlib', { search: /[a-z]/i.test(q) ? '' : q, page, per_page: 100 }); privateRows.push(...res.items); categories = res.categories || []; totalPages = res.pages; page++ } while (page <= totalPages)
    if (seq !== searchSequence || user !== (state.user?.id || 0)) return
    results.value.push(...privateRows.filter(one=>matches(`${one.title} ${one.url}`,q)).map((one) => ({ ...one, key: `library:${one.id}`, sourceLabel: '私有库', location: categories.find((cat) => cat.id === one.category_id)?.title || '未分类' })))
  } catch (err) { if (seq === searchSequence) say(err.message) }
  finally { if (seq === searchSequence) loading.value = false }
}
watch([keyword, personal, () => state.user?.id, () => state.items, () => state.dock], () => { clearTimeout(timer); timer = setTimeout(runPersonalSearch, 150); active.value = 0 }, { deep: true })
function onKey(event) {
  if (event.key === 'Escape') { keyword.value = ''; menuOpen.value = false; results.value = [] }
  if (personal.value && ['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); active.value = Math.max(0, Math.min(results.value.length - 1, active.value + (event.key === 'ArrowDown' ? 1 : -1))) }
}
function shortcut(event) {
  if (event.target.closest('input,textarea,select,[contenteditable=true]')) return
  if (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) { event.preventDefault(); personal.value = true; input.value?.focus() }
}
const menuOpen = ref(false)
const root = ref(null)
const engineTrigger = ref(null), engineMenu = ref(null)
watch(personal, () => { menuOpen.value = false })

const engines = computed(() => enabledEngines(state.settings))

// settings 里记着的那个被停用了，就顺延到第一个还启用的，不改数据。
const engine = computed(
  () => engines.value.find((one) => one.id === state.settings.search_engine) || engines.value[0] || null
)

function submit() {
  const q = keyword.value.trim()

  if (!q) {
    return
  }

  try { addHistory(draftIdentity(state.user), q, state.settings.search_history !== false); history.value=readHistory(draftIdentity(state.user)) } catch(e) { say('搜索历史未保存：'+e.message) }
  if (personal.value) { const row = results.value[active.value]; if (row) { openLink(row.url); keyword.value = '' }; return }

  if (!engine.value) {
    say('还没有启用任何搜索引擎，去「设置 → 搜索引擎」开一个')

    return
  }

  window.open(buildSearchUrl(engine.value, q), '_blank', 'noopener')
}

function pick(id) {
  setSetting('search_engine', id)
  menuOpen.value = false
  nextTick(() => engineTrigger.value?.focus())
}

async function toggleEngines() {
  menuOpen.value = !menuOpen.value
  if (!menuOpen.value) return
  await nextTick()
  const items = engineMenu.value?.querySelectorAll('[role=menuitemradio]')
  const selected = engines.value.findIndex(one => one.id === engine.value?.id)
  items?.[Math.max(0, selected)]?.focus()
}

function onEngineMenuKey(event) {
  if (event.key === 'Tab') { engineTrigger.value?.focus(); menuOpen.value = false; return }
  if (event.key === 'Escape') {
    event.preventDefault()
    menuOpen.value = false
    engineTrigger.value?.focus()
    return
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const items = [...engineMenu.value.querySelectorAll('[role=menuitemradio]')]
  const current = items.indexOf(document.activeElement)
  const target = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
    : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  items[target]?.focus()
}

function onDocClick(event) {
  if (menuOpen.value && root.value && !root.value.contains(event.target)) {
    menuOpen.value = false
  }
}

onMounted(() => { document.addEventListener('click', onDocClick); document.addEventListener('keydown', shortcut) })
onBeforeUnmount(() => { document.removeEventListener('click', onDocClick); document.removeEventListener('keydown', shortcut); clearTimeout(timer); clearTimeout(suggestTimer); suggestionSequence++; searchSequence++ })
</script>

<template>
  <div v-if="state.settings.search_visible !== false" ref="root" class="search" :class="{ 'is-follow-dark': state.settings.search_dark_follow !== false }">
    <span class="search__glass" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8" />
        <line x1="16" y1="16" x2="21" y2="21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </span>

    <input
      ref="input"
      v-model="keyword"
      role="combobox"
      aria-label="搜索"
      :aria-expanded="personal && !!keyword"
      :aria-activedescendant="personal && results.length ? `personal-result-${active}` : undefined"
      @focus="focused=true; history=readHistory(draftIdentity(state.user))"
      @keydown="onKey"
      class="search__input"
      type="text"
      :placeholder="personal ? '搜索我的书签…' : engine ? `用 ${engine.name} 搜索…` : '没有启用的搜索引擎'"
      autocomplete="off"
      spellcheck="false"
      @keydown.enter="submit"
    >

    <select v-model="personal" class="search__engine search__range" aria-label="搜索范围"><option :value="false">网页搜索</option><option :value="true">我的书签</option></select>
    <button class="search__scope" type="button" :aria-label="personal ? '切换到网页搜索' : '切换到我的书签'" :title="personal ? '切换到网页搜索' : '切换到我的书签'" :aria-pressed="personal" @click="personal = !personal">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path v-if="personal" d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4V5Z" />
        <template v-else><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></template>
      </svg>
    </button>
    <div v-if="onlineSuggestions.length" class="search__menu"><small>Bing 在线联想</small><button v-for="q in onlineSuggestions" :key="q" class="search__item" @click="keyword=q">{{ q }}</button></div>
    <button v-if="appConfig.searchServices?.translate && state.settings.search_translate && keyword" @click="openLink('https://www.bing.com/translator?from=auto&to=zh-Hans&text='+encodeURIComponent(keyword))">Bing 翻译</button>
    <div v-if="answer!==null" class="search__menu">{{ keyword }} = {{ answer }}</div>
    <div v-else-if="focused && !keyword && state.settings.search_history !== false && history.length" class="search__menu"><button v-for="q in history" :key="q" class="search__item" @click="keyword=q">{{ q }}</button><button @click="clearHistory(draftIdentity(state.user)); history=[]">清空历史</button></div>
    <SearchResults v-if="personal && keyword" :items="results" :active="active" :loading="loading" @close="keyword = ''" />
    <button
      v-if="!personal"
      ref="engineTrigger"
      class="search__engine search__brand"
      type="button"
      :disabled="!engine"
      :aria-label="engine ? `切换搜索引擎，当前为 ${engine.name}` : '没有启用的搜索引擎'"
      :title="engine ? `搜索引擎：${engine.name}` : '没有启用的搜索引擎'"
      aria-haspopup="menu"
      :aria-expanded="menuOpen"
      aria-controls="search-engine-menu"
      @click.stop="toggleEngines"
      @keydown.down.prevent="menuOpen || toggleEngines()"
      @keydown.up.prevent="menuOpen || toggleEngines()"
    >
      <EngineIcon :engine="engine" />
      <svg class="search__caret" :class="{ 'is-open': menuOpen }" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
    </button>

    <div v-if="menuOpen" id="search-engine-menu" ref="engineMenu" class="search__menu search__engines" role="menu" aria-label="搜索引擎" @keydown="onEngineMenuKey">
      <button
        v-for="item in engines"
        :key="item.id"
        class="search__item search__engine-item"
        :class="{ 'is-on': item.id === engine?.id }"
        type="button"
        role="menuitemradio"
        :aria-checked="item.id === engine?.id"
        tabindex="-1"
        @click.stop="pick(item.id)"
      >
        <EngineIcon :engine="item" />
        <span class="search__engine-name">{{ item.name }}</span>
        <svg v-if="item.id === engine?.id" class="search__check" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 3.2 3.2L13 4.5" /></svg>
      </button>

      <p v-if="!engines.length" class="search__empty">没有启用的引擎</p>
    </div>
  </div>
</template>

<style scoped>
  /*
   * 外观全部走设置里注入的 CSS 变量（见 store.js 的 cssVars）：
   * 长度/高度/圆角是 px，不透明度是整体 opacity，毛玻璃是背景模糊半径。
   * 长度给了 400-1200 的自由度，小屏用 92vw 兜一下，免得撑破。
   */
  .search {
    /* 浅色玻璃保持原外观；深色跟随关闭时也使用这组局部颜色。 */
    --ut-search-surface: rgba(255, 255, 255, 0.48);
    --ut-search-line: rgba(255, 255, 255, 0.76);
    --ut-search-fill: rgba(120, 120, 128, 0.12);
    --ut-search-fill-press: rgba(120, 120, 128, 0.22);
    --ut-search-control-radius: max(6px, min(12px, calc(var(--ut-search-radius, 20px) - 5px)));
    position: relative;
    /*
     * 下拉菜单要盖住下方磁贴。磁贴是带 z-index 的定位元素（勾选框那块），
     * 而搜索框因为 backdrop-filter 早已自成层叠上下文，不写 z-index 就只算 0 层，
     * DOM 在后的磁贴会整体压到菜单上面 —— 菜单看着就是"被下方容器遮挡"。
     * 给个明确层级，和下面那层内容拉开。
     */
    z-index: 40;
    display: flex;
    align-items: center;
    width: min(var(--ut-search-width, 687px), 92vw);
    height: var(--ut-search-height, 40px);
    padding: 0 7px 0 20px;
    border: 1px solid var(--ut-search-line);
    border-radius: var(--ut-search-radius, 20px);
    background: var(--ut-glass-sheen), var(--ut-search-surface);
    box-shadow: var(--ut-shadow-glass);
    color-scheme: light;
    backdrop-filter: blur(var(--ut-search-blur, 4px)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-search-blur, 4px)) saturate(var(--ut-glass-saturate));
    opacity: var(--ut-search-opacity, 1);
    transition: border-color var(--ut-dur) var(--ut-ease), box-shadow var(--ut-dur) var(--ut-ease),
      opacity var(--ut-dur) var(--ut-ease);
  }

  .search:focus-within {
    border-color: var(--ut-accent-line);
    box-shadow: var(--ut-glass-rim), 0 0 0 4px var(--ut-accent-weak), 0 12px 36px rgba(30, 57, 88, 0.10);
  }

  :root[data-uptab-theme="dark"] .search.is-follow-dark {
    --ut-search-surface: var(--ut-glass);
    --ut-search-line: var(--ut-glass-line);
    --ut-search-fill: var(--ut-fill);
    --ut-search-fill-press: var(--ut-fill-press);
    --ut-search-ink: var(--ut-ink);
    --ut-search-ink-dim: var(--ut-ink-dim);
    color-scheme: dark;
  }

  .search__glass {
    display: grid;
    place-items: center;
    margin-right: 10px;
    color: var(--ut-search-ink-dim);
  }

  .search__glass svg {
    width: 16px;
    height: 16px;
  }

  .search__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    background: none;
    outline: none;
    color: var(--ut-search-ink, #1c1c1e);
    font-size: 14px;
    letter-spacing: 0.015em;
  }

  .search__input::placeholder {
    color: var(--ut-search-ink-dim, rgba(60, 60, 67, 0.62));
  }

  .search__engine {
    display: flex;
    align-items: center;
    gap: 6px;
    height: min(36px, calc(var(--ut-search-height, 40px) - 10px));
    padding: 0 14px;
    border-radius: var(--ut-search-control-radius);
    background: transparent;
    border: 0;
    flex-shrink: 0;
    color: var(--ut-search-ink, #1c1c1e);
    font-size: 12.5px;
    transition: background var(--ut-dur-fast) var(--ut-ease), box-shadow var(--ut-dur-fast) var(--ut-ease), transform var(--ut-dur-fast) var(--ut-ease);
  }

  .search__engine:hover:not(:disabled), .search__engine[aria-expanded=true] {
    background: var(--ut-search-fill-press);
  }

  .search__brand { gap: 5px; padding: 0 7px; margin-left: 6px; background: var(--ut-search-fill); }
  .search__brand:active:not(:disabled) { transform: scale(.96); }
  .search__brand .engine-icon { --engine-icon-size: min(24px, calc(var(--ut-search-height, 40px) - 14px)); }

  .search__range {
    max-width: 110px;
    cursor: pointer;
  }

  .search__engine:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: -2px; }

  .search__caret {
    flex: 0 0 auto;
    color: var(--ut-search-ink-dim);
    transition: transform var(--ut-dur-fast) var(--ut-ease);
  }
  .search__caret.is-open { transform: rotate(180deg); }

  .search__engine:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .search__empty {
    margin: 0;
    padding: 9px 12px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
  }

  .search__menu {
    position: absolute;
    top: calc(100% + 8px);
    right: 8px;
    min-width: 132px;
    padding: 6px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-lg);
    background: var(--ut-glass-sheen), var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    z-index: 30;
  }

  .search__item {
    display: block;
    width: 100%;
    padding: 9px 12px;
    border-radius: 9px;
    text-align: left;
    font-size: 13px;
    color: var(--ut-ink-dim);
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .search__item:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .search__item.is-on {
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
  }

  .search__engines { min-width: 184px; max-width: calc(100vw - 40px); padding: 5px; border-radius: 17px; }
  .search__engine-item { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 7px 10px; border-radius: 12px; }
  .search__engine-item + .search__engine-item { margin-top: 3px; }
  .search__engine-item.is-on { background: var(--ut-accent-weak); color: var(--ut-accent); }
  .search__engine-item:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: -2px; background: var(--ut-fill); }
  .search__engine-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .search__check { flex: 0 0 auto; }

  .search__scope { display: none; }

  @media (max-width: 768px) {
    .search {
      --ut-search-height: 50px;
      --ut-search-control-radius: 11px;
      width: min(100%, 480px);
      min-width: 0;
      height: var(--ut-search-height);
      border-radius: 16px;
    }
    .search__input { min-width: 0; }
    .search__engine { flex-shrink: 0; padding: 0 10px; }
    .search__brand { padding: 0 8px; }
    select.search__engine { display: none; }
    .search__scope { display: grid; place-items: center; flex: 0 0 40px; height: 40px; border-radius: 12px; color: var(--ut-search-ink); }
    .search__scope[aria-pressed=true] { background: var(--ut-search-fill); color: var(--ut-accent); }
    .search__scope:focus-visible { outline: 2px solid var(--ut-accent); outline-offset: -2px; }
  }
</style>
