<script setup>
import { computed, onMounted, ref } from 'vue'
import { state, loadBookmarks, saveBookmark, removeBookmark, saveBookmarkCategory, placeBookmark, askConfirm } from '../store.js'
const search = ref(''), category = ref(-1), page = ref(1), draft = ref(null), categoryDraft = ref(null), target = ref('page')
const data = computed(() => state.bookmarks || { items: [], categories: [], pages: 1, total: 0 })
const categories = computed(() => data.value.categories || [])
const folders = computed(() => state.items.filter((one) => one.kind === 'folder' && one.page_id === state.marketPageId))
function path(id) {
  const parts = [], seen = new Set()
  while (id && !seen.has(id)) { seen.add(id); const row = categories.value.find((one) => one.id === id); if (!row) break; parts.unshift(row.title); id = row.parent_id }
  return parts.join(' / ')
}
const breadcrumb = computed(() => category.value === -1 ? '全部书签' : category.value === 0 ? '未分类' : path(category.value))
function load(p = 1) { page.value = p; return loadBookmarks({ search: search.value, category_id: category.value, page: p }) }
function edit(item = null) { draft.value = item ? { ...item } : { id: 0, title: '', url: '', description: '', category_id: category.value > 0 ? category.value : 0 } }
async function save() { if (await saveBookmark(draft.value.id, draft.value)) { draft.value = null; await load(page.value) } }
async function saveCategory() { if (await saveBookmarkCategory(categoryDraft.value.id, categoryDraft.value)) { categoryDraft.value = null; await load() } }
function remove(item, isCategory = false) {
  askConfirm({ title: isCategory ? '删除分类' : '删除库书签', text: `删除「${item.title}」？桌面副本会继续保留。`, danger: true, onOk: async () => { if (await removeBookmark(item.id, isCategory)) { if (isCategory) category.value = -1; await load() } } })
}
function add(item) {
  const dest = target.value === 'dock' ? { zone: 'dock', page_id: 0, parent_id: 0 } : { zone: 'grid', page_id: state.marketPageId, parent_id: target.value.startsWith('folder:') ? Number(target.value.slice(7)) : 0 }
  return placeBookmark(item, dest)
}
onMounted(() => load())
</script>
<template>
  <div class="my-bookmarks">
    <h2>我的书签</h2>
    <p class="hint">{{ state.user ? '当前账号的私有书签库' : '仅保存在本机浏览器' }} · 桌面与书签库各自保存独立副本</p>
    <form class="toolbar" @submit.prevent="load()">
      <input v-model="search" aria-label="搜索我的书签" placeholder="标题、网址或描述">
      <button type="submit">搜索</button><button type="button" @click="edit()">新建书签</button>
      <button type="button" @click="categoryDraft = { id: 0, title: '', parent_id: category > 0 ? category : 0 }">新建分类</button>
    </form>
    <div class="toolbar">
      <select v-model.number="category" aria-label="私有分类" @change="load()"><option :value="-1">全部书签</option><option :value="0">未分类</option><option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ path(cat.id) }}</option></select>
      <select v-model="target" aria-label="书签投放位置"><option value="page">当前页签</option><option value="dock">Dock</option><option v-for="folder in folders" :key="folder.id" :value="`folder:${folder.id}`">文件夹：{{ folder.title }}</option></select>
      <template v-if="category !== -1 && category !== 0"><button type="button" @click="categoryDraft = { ...categories.find((one) => one.id === category) }">编辑分类</button><button type="button" @click="remove(categories.find((one) => one.id === category), true)">删除分类</button></template>
    </div>
    <p class="hint" aria-label="分类面包屑">{{ breadcrumb }} · {{ data.total }} 条</p>
    <form v-if="categoryDraft" class="edit-form" @submit.prevent="saveCategory">
      <input v-model="categoryDraft.title" aria-label="分类名称" required maxlength="160" placeholder="分类名称">
      <select v-model.number="categoryDraft.parent_id" aria-label="父分类"><option :value="0">顶级分类</option><option v-for="cat in categories.filter((one) => one.id !== categoryDraft.id)" :key="cat.id" :value="cat.id">{{ path(cat.id) }}</option></select>
      <button>保存分类</button><button type="button" @click="categoryDraft = null">取消</button>
    </form>
    <form v-if="draft" class="edit-form" @submit.prevent="save">
      <input v-model="draft.title" aria-label="书签名称" required maxlength="160" placeholder="名称">
      <input v-model="draft.url" aria-label="书签网址" required type="url" placeholder="https://">
      <input v-model="draft.description" aria-label="书签描述" maxlength="200" placeholder="描述">
      <select v-model.number="draft.category_id" aria-label="书签分类"><option :value="0">未分类</option><option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ path(cat.id) }}</option></select>
      <button>保存书签</button><button type="button" @click="draft = null">取消</button>
    </form>
    <p v-if="state.bookmarksLoading" role="status">正在读取…</p>
    <p v-else-if="!data.items.length" class="hint">没有匹配的书签。可新建、导入，或把桌面书签存入库。</p>
    <article v-for="item in data.items" :key="item.id" class="bookmark-row">
      <div class="bookmark-copy"><a :href="item.url" target="_blank" rel="noopener">{{ item.title }}</a><small>{{ item.url }}</small><small>{{ path(item.category_id) || '未分类' }}</small></div>
      <div class="row-actions"><button :disabled="state.busy" @click="add(item)">添加</button><button @click="edit(item)">编辑</button><button @click="remove(item)">删除</button></div>
    </article>
    <nav class="toolbar" aria-label="书签分页"><button :disabled="page <= 1" @click="load(page - 1)">上一页</button><span>{{ page }} / {{ data.pages }}</span><button :disabled="page >= data.pages" @click="load(page + 1)">下一页</button></nav>
  </div>
</template>
<style scoped>
.my-bookmarks{min-width:0;padding:8px 4px}.hint{color:var(--ut-ink-dim);font-size:12px;line-height:1.7}.toolbar,.row-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0}.toolbar input{flex:1;min-width:120px}input,select,button{padding:9px 12px;border:1px solid var(--ut-line);border-radius:10px;background:var(--ut-glass);color:var(--ut-ink);max-width:100%}button{cursor:pointer}button:disabled{opacity:.45}.edit-form{display:grid;gap:10px;padding:16px;border:1px solid var(--ut-accent-line);border-radius:14px;margin:16px 0}.bookmark-row{display:flex;gap:12px;justify-content:space-between;border-bottom:1px solid var(--ut-line);padding:14px 0}.bookmark-copy{min-width:0;display:grid;gap:5px}.bookmark-copy a{color:var(--ut-ink)}small{overflow-wrap:anywhere;color:var(--ut-ink-dim)}.row-actions{flex-shrink:0}.toolbar select{min-width:0;flex:1}@media(max-width:600px){.bookmark-row{flex-direction:column}.row-actions{margin:0}.toolbar select{flex-basis:100%}}
</style>
