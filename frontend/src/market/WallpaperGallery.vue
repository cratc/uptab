<script setup>
import { computed, ref, onMounted } from 'vue'
import { state, setSetting, loadWallpapers, uploadCustomWallpaper, uploadAccountWallpaper, removeCustomWallpaper, removeAccountWallpaper, applyWallpaper, say, downloadWallpaper } from '../store.js'
import SettingsIcon from '../settings/SettingsIcon.vue'

const source = ref('all'), category = ref('all'), onlyFavorite = ref(false)
const preview = ref(null), uploadTo = ref('local'), busy = ref(false), applying = ref(false), removing = ref(false), previewError = ref(false)
const SOURCES = [{ id:'all', label:'全部图片' }, { id:'builtin', label:'内置壁纸' }, { id:'site', label:'站点图库' }, { id:'local', label:'本机上传' }, { id:'account', label:'账号图片' }]
const CATEGORIES = [{ id:'all', label:'全部分类' }, { id:'abstract', label:'抽象' }, { id:'nature', label:'自然色调' }, { id:'city', label:'城市光影' }, { id:'minimal', label:'极简' }, { id:'uncategorized', label:'未分类' }]
function json(key, fallback) { try { return JSON.parse(state.settings[key] || JSON.stringify(fallback)) } catch { return fallback } }
const favorites = computed(() => { const value=json('wall_favorites', []); return Array.isArray(value) ? value : [] })
const categories = computed(() => { const value=json('wall_categories', {}); return value && typeof value==='object' && !Array.isArray(value) ? value : {} })
const sources = computed(() => SOURCES.filter(item => item.id !== 'account' || state.user))
const all = computed(() => [
  ...state.wallpapers.map(w => ({ ...w, ref:w.ref || w.url, source:w.source === 'builtin' ? 'builtin' : 'site' })),
  ...state.customWallpapers.map(w => ({ ...w, title:w.name, ref:'local:' + w.id, source:'local' })),
  ...state.accountWallpapers.map(w => ({ ...w, source:'account' })),
])
const rows = computed(() => all.value.filter(w => (source.value === 'all' || source.value === w.source) && (category.value === 'all' || (categories.value[w.ref] || w.category || 'uncategorized') === category.value) && (!onlyFavorite.value || favorites.value.includes(w.ref))))
function sourceTitle(w) { return SOURCES.find(item => item.id === w.source)?.label || '图片' }
function details(w) {
  const values = []
  if (w.width && w.height) values.push(w.width + ' × ' + w.height)
  if (w.size) values.push(w.size < 1048576 ? Math.max(1, Math.round(w.size / 1024)) + ' KB' : (w.size / 1048576).toFixed(1) + ' MB')
  return values.join(' · ') || sourceTitle(w)
}
function favorite(w) { setSetting('wall_favorites', JSON.stringify(favorites.value.includes(w.ref) ? favorites.value.filter(ref => ref !== w.ref) : [...favorites.value, w.ref])) }
function categorize(w, value) { setSetting('wall_categories', JSON.stringify({ ...categories.value, [w.ref]:value })) }
function showPreview(w) { previewError.value=false; preview.value=w }
async function upload(event) {
  busy.value=true
  try { for (const file of event.target.files || []) await (uploadTo.value === 'account' ? uploadAccountWallpaper : uploadCustomWallpaper)(file) }
  finally { event.target.value=''; busy.value=false }
}
async function apply(w) {
  if (applying.value) return
  applying.value=true
  try {
    const ok=await window.uptabWallpaper.apply({ ...state.settings, wallpaper:w.ref }, w.url)
    if (ok) { applyWallpaper(w.ref, w.title); if (preview.value?.ref === w.ref) preview.value=null }
    else say('图片无法读取，保留原背景')
  } catch { say('图片无法读取，保留原背景') }
  finally { applying.value=false }
}
async function remove(w) {
  if (removing.value) return
  removing.value=true
  try {
    await (w.source === 'account' ? removeAccountWallpaper : removeCustomWallpaper)(w.id)
    const remaining=w.source === 'account' ? state.accountWallpapers : state.customWallpapers
    if (!remaining.some(item => String(item.id) === String(w.id)) && preview.value?.ref === w.ref) preview.value=null
  } finally { removing.value=false }
}
onMounted(loadWallpapers)
</script>

<template>
  <div class="wall-gallery">
    <nav class="source-tabs" aria-label="壁纸来源">
      <button v-for="item in sources" :key="item.id" type="button" :class="{ 'is-on':source === item.id }" :aria-pressed="source === item.id" @click="source=item.id">{{ item.label }}</button>
    </nav>
    <div class="gallery-toolbar">
      <p class="gallery-count"><strong>{{ rows.length }}</strong> 张壁纸<span v-if="state.wallpapersLoading" role="status"> · 正在读取…</span></p>
      <div class="gallery-filters">
        <select v-model="category" aria-label="筛选壁纸分类"><option v-for="item in CATEGORIES" :key="item.id" :value="item.id">{{ item.label }}</option></select>
        <button class="favorite-filter" type="button" :class="{ 'is-on':onlyFavorite }" :aria-pressed="onlyFavorite" @click="onlyFavorite=!onlyFavorite"><span aria-hidden="true">{{ onlyFavorite ? '★' : '☆' }}</span> 仅收藏</button>
      </div>
    </div>
    <details class="wallpaper-import">
      <summary><span class="import-icon"><SettingsIcon name="wallpaper" /></span><span><strong>添加自己的壁纸</strong><small>从这台设备选择喜欢的图片</small></span><span class="import-plus" aria-hidden="true">＋</span></summary>
      <div class="import-body">
        <p>{{ state.user ? '默认仅保存在此浏览器，也可以主动选择同步到账号。' : '图片仅保存在此浏览器，登录后可选择同步到账号。' }}</p>
        <div class="import-actions"><select v-model="uploadTo" aria-label="壁纸上传位置"><option value="local">仅本机</option><option v-if="state.user" value="account">同步到账号</option></select><label class="gallery-button primary pick-file" :class="{ 'is-busy':busy }"><input type="file" aria-label="上传壁纸图片" accept="image/jpeg,image/png,image/webp" multiple :disabled="busy" @change="upload">{{ busy ? '正在添加…' : '选择图片' }}</label><span>JPG、PNG、WebP</span></div>
        <p v-if="state.mediaMessage" class="media-message" role="status">{{ state.mediaMessage }}</p>
      </div>
    </details>
    <div v-if="rows.length" class="gallery-grid">
      <article v-for="w in rows" :key="w.ref" class="wallpaper-card" :class="{ 'is-current':state.settings.wallpaper === w.ref }">
        <div class="card-image">
          <button class="image" type="button" :aria-label="'预览：' + w.title" @click="showPreview(w)"><img :src="w.thumb || w.url" :alt="w.title" loading="lazy"><span class="image-hint">预览壁纸</span></button>
          <span v-if="state.settings.wallpaper === w.ref" class="current-badge">✓ 使用中</span>
          <button class="card-favorite" type="button" :class="{ 'is-on':favorites.includes(w.ref) }" :aria-label="(favorites.includes(w.ref) ? '取消收藏：' : '收藏：') + w.title" :aria-pressed="favorites.includes(w.ref)" @click="favorite(w)">{{ favorites.includes(w.ref) ? '★' : '☆' }}</button>
        </div>
        <div class="card-info"><div><h3>{{ w.title }}</h3><p>{{ sourceTitle(w) }}<span v-if="w.width >= 2560"> · 高清</span></p></div><button class="card-apply" type="button" :aria-label="'应用：' + w.title" :disabled="applying || state.settings.wallpaper === w.ref" @click="apply(w)">{{ state.settings.wallpaper === w.ref ? '已应用' : '应用' }}</button></div>
      </article>
    </div>
    <div v-else-if="!state.wallpapersLoading" class="gallery-empty"><SettingsIcon name="wallpaper" /><strong>{{ onlyFavorite ? '还没有收藏的壁纸' : '这里还没有壁纸' }}</strong><p>{{ onlyFavorite ? '点击图片右上角的星标，即可收藏喜欢的背景。' : '试试其他来源或分类，也可以添加自己的图片。' }}</p><button v-if="onlyFavorite || category !== 'all'" class="gallery-button" type="button" @click="onlyFavorite=false; category='all'">清除筛选</button></div>
    <Teleport to="body">
      <div v-if="preview" class="wallpaper-preview-mask" @click.self="preview=null">
        <section class="wallpaper-preview" v-dialog-focus="() => preview=null" role="dialog" aria-label="壁纸裁剪预览" aria-modal="true">
          <header class="preview-head"><div><span>{{ sourceTitle(preview) }}</span><h2>{{ preview.title }}</h2></div><button class="preview-close" type="button" aria-label="关闭壁纸预览" @click="preview=null">✕</button></header>
          <div class="preview-scroll ut-scroll"><div class="crop"><img :src="preview.url" :alt="preview.title" @error="previewError=true"></div><p class="crop-note">{{ previewError ? '这张图片暂时无法读取，请重新选择。' : '桌面将居中填满屏幕，显示范围随屏幕比例调整。' }}</p><div class="preview-meta"><p>{{ details(preview) }}<span v-if="preview.license"> · {{ preview.license }}</span></p><label>分类<select aria-label="壁纸分类" :value="categories[preview.ref] || preview.category || 'uncategorized'" @change="categorize(preview,$event.target.value)"><option v-for="item in CATEGORIES.filter(item => item.id !== 'all')" :key="item.id" :value="item.id">{{ item.label }}</option></select></label></div></div>
          <footer class="preview-actions"><button class="gallery-button" type="button" :aria-pressed="favorites.includes(preview.ref)" @click="favorite(preview)">{{ favorites.includes(preview.ref) ? '★ 已收藏' : '☆ 收藏' }}</button><button v-if="preview.source === 'local' || preview.source === 'account'" class="gallery-button danger" type="button" :disabled="removing" @click="remove(preview)">删除{{ preview.source === 'local' ? '本机' : '账号' }}图片</button><span class="actions-spacer" /><button class="gallery-button" type="button" :disabled="previewError" @click="downloadWallpaper(preview.url,preview.title)">下载</button><button class="gallery-button primary" type="button" :disabled="applying || previewError" @click="apply(preview)">{{ applying ? '正在应用…' : '应用壁纸' }}</button></footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.wall-gallery { min-width:0; color:var(--ut-ink); }
.source-tabs { display:flex; gap:5px; flex-wrap:wrap; padding:4px; border:1px solid var(--ut-line); border-radius:12px; background:var(--ut-fill-3); }
.source-tabs button { flex:1; min-height:34px; padding:6px 10px; border:1px solid transparent; border-radius:8px; background:transparent; color:var(--ut-ink-dim); font-size:12px; white-space:nowrap; }
.source-tabs button:hover { color:var(--ut-ink); }
.source-tabs button.is-on { border-color:var(--ut-line); background:var(--ut-glass-strong); box-shadow:var(--ut-shadow-sm); color:var(--ut-accent); font-weight:600; }
.gallery-toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin:18px 0; }
.gallery-count { margin:0; color:var(--ut-ink-dim); font-size:12px; line-height:1.6; }
.gallery-count strong { color:var(--ut-ink); font-size:14px; font-weight:600; margin-right:3px; }
.gallery-filters { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
.gallery-filters select { width:116px; }
.favorite-filter { display:flex; align-items:center; gap:5px; min-height:36px; padding:6px 10px; border:1px solid var(--ut-line); border-radius:10px; background:var(--ut-glass-thin); color:var(--ut-ink-dim); font-size:12px; white-space:nowrap; }
.favorite-filter span { font-size:16px; line-height:1; }
.favorite-filter.is-on { border-color:var(--ut-accent-line); background:var(--ut-accent-weak); color:var(--ut-accent); }
.wallpaper-import { margin:0 0 22px; border:1px solid var(--ut-line); border-radius:14px; background:var(--ut-glass-thin); }
.wallpaper-import summary { display:flex; align-items:center; gap:12px; min-height:76px; padding:14px 16px; cursor:pointer; list-style:none; }
.wallpaper-import summary::-webkit-details-marker { display:none; }
.import-icon { display:grid; place-items:center; flex:0 0 36px; width:36px; height:36px; border-radius:10px; background:var(--ut-accent-weak); color:var(--ut-accent); }
.import-icon svg { width:20px; height:20px; }
.wallpaper-import summary > span:nth-child(2) { display:grid; gap:4px; min-width:0; }
.wallpaper-import summary strong { font-size:13px; font-weight:600; }
.wallpaper-import summary small { color:var(--ut-ink-dim); font-size:11px; line-height:1.5; }
.import-plus { margin-left:auto; color:var(--ut-ink-dim); font-size:20px; font-weight:300; }
.wallpaper-import[open] .import-plus { transform:rotate(45deg); }
.import-body { padding:0 16px 16px; }
.import-body > p { margin:0 0 12px; color:var(--ut-ink-dim); font-size:12px; line-height:1.8; }
.import-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.import-actions > span { color:var(--ut-ink-dim); font-size:11px; }
.pick-file { position:relative; cursor:pointer; }
.pick-file input { position:absolute; width:1px; height:1px; opacity:0; overflow:hidden; clip-path:inset(50%); }
.pick-file:focus-within { outline:2px solid var(--ut-accent); outline-offset:3px; }
.pick-file.is-busy { opacity:.5; cursor:wait; }
.import-body > .media-message { margin:12px 0 0; }
.gallery-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:18px; }
.wallpaper-card { min-width:0; overflow:hidden; border:1px solid var(--ut-line); border-radius:16px; background:var(--ut-glass-thin); transition:border-color var(--ut-dur-fast),box-shadow var(--ut-dur-fast); }
.wallpaper-card:hover { border-color:var(--ut-line-strong); box-shadow:var(--ut-shadow-sm); }
.wallpaper-card.is-current { border-color:var(--ut-accent-line); }
.card-image { position:relative; }
.image { display:block; width:100%; aspect-ratio:16 / 10; padding:0; overflow:hidden; background:var(--ut-fill-3); }
.image img { display:block; width:100%; height:100%; object-fit:cover; transition:transform var(--ut-dur-slow) var(--ut-ease); }
.image:hover img { transform:scale(1.035); }
.image-hint { position:absolute; bottom:10px; left:50%; transform:translateX(-50%); padding:5px 10px; border:1px solid #fff6; border-radius:7px; background:#18233180; color:#fff; font-size:11px; opacity:0; pointer-events:none; transition:opacity var(--ut-dur-fast); }
.image:hover .image-hint,.image:focus-visible .image-hint { opacity:1; }
.card-favorite { position:absolute; top:10px; right:10px; display:grid; place-items:center; width:30px; height:30px; padding:0; border:1px solid #fff9; border-radius:9px; background:var(--ut-glass-strong); color:var(--ut-ink-dim); backdrop-filter:blur(12px); font-size:18px; }
.card-favorite.is-on { color:var(--ut-accent); }
.current-badge { position:absolute; top:10px; left:10px; padding:5px 7px; border-radius:7px; background:var(--ut-accent); color:var(--ut-ink-on-accent); font-size:10px; pointer-events:none; }
.card-info { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:13px 14px; }
.card-info > div { min-width:0; }
.card-info h3 { margin:0 0 5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; font-weight:600; line-height:1.4; }
.card-info p { margin:0; color:var(--ut-ink-dim); font-size:10px; line-height:1.5; }
.card-apply { flex-shrink:0; min-height:30px; padding:5px 10px; border:1px solid var(--ut-accent-line); border-radius:8px; background:var(--ut-accent-weak); color:var(--ut-accent); font-size:11px; line-height:1.5; }
.card-apply:disabled { border-color:transparent; background:var(--ut-fill-3); color:var(--ut-ink-dim); }
.gallery-empty { display:flex; flex-direction:column; align-items:center; gap:10px; padding:44px 16px; text-align:center; }
.gallery-empty > svg { width:32px; height:32px; color:var(--ut-ink-3); margin-bottom:5px; }
.gallery-empty strong { font-size:14px; font-weight:600; }
.gallery-empty p { margin:0 0 4px; color:var(--ut-ink-dim); font-size:12px; line-height:1.8; }
.gallery-button { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:36px; padding:7px 13px; border:1px solid var(--ut-line); border-radius:10px; background:var(--ut-glass-thin); color:var(--ut-ink); font:inherit; font-size:13px; line-height:1.5; text-decoration:none; cursor:pointer; }
.gallery-button:hover:not(:disabled) { background:var(--ut-fill); border-color:var(--ut-line-strong); }
.gallery-button.primary { background:var(--ut-accent); border-color:var(--ut-accent); color:var(--ut-ink-on-accent); }
.gallery-button.primary:hover:not(:disabled) { background:var(--ut-accent-press); border-color:var(--ut-accent-press); }
.gallery-button.danger { color:var(--ut-danger); }
.gallery-button:disabled { opacity:.45; cursor:not-allowed; }
.wallpaper-preview-mask { --preview-toolbar-height:0px; position:fixed; inset:0; top:var(--preview-toolbar-height); z-index:1100; display:grid; place-items:center; padding:24px; background:var(--ut-scrim); backdrop-filter:blur(var(--ut-scrim-blur)); color:var(--ut-ink); }
body.admin-bar .wallpaper-preview-mask { --preview-toolbar-height:32px; }
.wallpaper-preview { display:flex; flex-direction:column; min-width:0; max-height:calc(100dvh - 48px - var(--preview-toolbar-height)); width:min(860px,100%); overflow:hidden; border:1px solid var(--ut-glass-line); border-radius:24px; background:var(--ut-glass-sheen),var(--ut-panel-glass); backdrop-filter:blur(36px); box-shadow:var(--ut-glass-rim),var(--ut-shadow-lg); }
.preview-head { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:22px 24px; border-bottom:1px solid var(--ut-line); }
.preview-head span { color:var(--ut-ink-dim); font-size:11px; }
.preview-head h2 { margin:6px 0 0; font-size:21px; font-weight:600; }
.preview-close { flex-shrink:0; display:grid; place-items:center; width:36px; height:36px; border:1px solid var(--ut-line); border-radius:11px; background:var(--ut-glass); color:var(--ut-ink-dim); }
.preview-scroll { min-height:0; overflow:auto; padding:22px 24px; }
.crop { aspect-ratio:16 / 9; overflow:hidden; border:1px solid var(--ut-line); border-radius:14px; background:var(--ut-fill-3); }
.crop img { display:block; width:100%; height:100%; object-fit:cover; }
.crop-note { margin:12px 0 16px; color:var(--ut-ink-dim); font-size:12px; line-height:1.8; }
.preview-meta { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
.preview-meta > p { margin:0; color:var(--ut-ink-dim); font-size:11px; }
.preview-meta label { display:flex; align-items:center; gap:8px; color:var(--ut-ink-dim); font-size:12px; }
.preview-meta select { min-width:0; min-height:36px; padding:6px 10px; border:1px solid var(--ut-line); border-radius:10px; background:var(--ut-glass-thin); color:var(--ut-ink); font:inherit; font-size:12px; }
.preview-meta option { color:var(--ut-ink); background:var(--ut-panel-solid); }
.preview-actions { display:flex; flex-wrap:wrap; gap:8px; padding:16px 24px; border-top:1px solid var(--ut-line); }
.actions-spacer { flex:1; }
:is(.wall-gallery,.wallpaper-preview-mask) :is(button,select,input,summary):focus-visible { outline:2px solid var(--ut-accent); outline-offset:3px; }
@media(max-width:782px) { body.admin-bar .wallpaper-preview-mask { --preview-toolbar-height:46px; } }
@media(max-width:700px) {
  .source-tabs { gap:3px; padding:3px; }
  .source-tabs button { flex:1 0 auto; min-height:36px; padding:6px 8px; font-size:11px; }
  .gallery-toolbar { margin:16px 0; }
  .gallery-filters { flex:1; justify-content:flex-end; }
  .gallery-filters select { width:108px; }
  .favorite-filter { min-height:40px; padding:6px 8px; }
  .gallery-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
  .card-info { flex-wrap:wrap; gap:9px; padding:11px; }
  .card-info h3 { font-size:12px; }
  .card-apply { min-height:34px; flex:1; }
  .card-image .image { aspect-ratio:4 / 3; }
  .card-favorite { top:7px; right:7px; width:28px; height:28px; }
  .current-badge { top:auto; bottom:7px; left:7px; }
  .wallpaper-preview-mask { padding:10px; }
  .wallpaper-preview { max-height:calc(100dvh - 20px - var(--preview-toolbar-height)); border-radius:22px; }
  .preview-head { padding:18px; }
  .preview-close { width:44px; height:44px; }
  .preview-scroll { padding:18px; }
  .preview-actions { padding:14px 18px; }
  .preview-actions .gallery-button { min-height:40px; padding-inline:11px; font-size:12px; }
  .preview-actions .danger { order:4; width:100%; background:transparent; border-color:transparent; }
  .gallery-button { min-height:40px; }
}
@media(prefers-reduced-motion:reduce) { .wallpaper-card,.image img,.image-hint { transition:none; } }
</style>


