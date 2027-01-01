<script setup>
import { computed, ref, watch } from 'vue'
import { state, closeMarket, setMarketSection, marketPage } from '../store.js'
import SettingsIcon from '../settings/SettingsIcon.vue'
import './market-controls.css'
import MyBookmarks from './MyBookmarks.vue'
import SiteRepo from './SiteRepo.vue'
import CustomSite from './CustomSite.vue'
import WidgetRepo from './WidgetRepo.vue'
import WallpaperRepo from './WallpaperRepo.vue'

const SECTIONS = [
  { id: 'bookmarks', label: '我的书签', icon: 'data', description: '管理自己的书签，添加到桌面、文件夹或底栏。' },
  { id: 'site', label: '网站仓库', icon: 'engine', description: '从站点收录的网站中，挑选常用内容。' },
  { id: 'custom', label: '自定义网站', icon: 'icon', description: '填写网址与名称，创建属于你的桌面书签。' },
  { id: 'widget', label: '小组件', icon: 'components', description: '把日常需要的信息，放在随手可见的地方。' },
  { id: 'wallpaper', label: '壁纸', icon: 'wallpaper', description: '浏览内置背景与自己的图片，预览后应用到整个桌面。' },
]
const pageOpen = ref(false)
const current = computed(() => SECTIONS.find(item => item.id === state.marketSection) || SECTIONS[1])
const targetTitle = computed(() => marketPage.value?.title || '主页')
watch(() => state.marketOpen, () => { pageOpen.value = false })
function pickSection(id) {
  pageOpen.value = false
  setMarketSection(id)
}
function pickPage(id) { state.marketPageId = id; pageOpen.value = false }
</script>

<template>
  <div v-if="state.marketOpen" class="mask" @click.self="closeMarket">
    <div class="market market-panel" v-dialog-focus="closeMarket" role="dialog" aria-modal="true" aria-label="内容市场">
      <aside class="market__side">
        <div class="market__brand"><span>为桌面添加灵感</span><h1>添加内容</h1></div>
        <nav class="market__nav ut-scroll" aria-label="内容分类">
          <span class="market__group">内容与外观</span>
          <button v-for="item in SECTIONS" :key="item.id" class="market__nav-item" :class="{ 'is-on': item.id === state.marketSection }" :aria-current="item.id === state.marketSection ? 'page' : undefined" type="button" @click="pickSection(item.id)">
            <SettingsIcon :name="item.icon" /><span>{{ item.label }}</span><span class="market__chevron" aria-hidden="true">›</span>
          </button>
        </nav>
        <p class="market__note"><span aria-hidden="true">✧</span> 让常用内容触手可及</p>
      </aside>
      <div class="market__main">
        <header class="market__head">
          <div class="market__heading"><span class="market__eyebrow">{{ state.marketSection === 'wallpaper' ? '桌面与外观' : '书签与组件' }}</span><h2>{{ current.label }}</h2><p>{{ current.description }}</p></div>
          <button class="market__close" type="button" title="关闭" aria-label="关闭添加面板" @click="closeMarket">✕</button>
        </header>
        <div v-if="state.marketSection !== 'wallpaper'" class="target">
          <span class="target__label">添加到</span>
          <div class="picker">
            <button class="picker__btn" type="button" :aria-expanded="pageOpen" aria-label="选择目标页签" @click="pageOpen = !pageOpen"><span class="picker__title">{{ targetTitle }}</span><span class="picker__caret" aria-hidden="true">⌄</span></button>
            <template v-if="pageOpen">
              <div class="picker__backdrop" @click="pageOpen = false" />
              <div class="picker__list"><button v-for="page in state.pages" :key="page.id" class="picker__item" :class="{ 'is-on': page.id === state.marketPageId }" type="button" @click="pickPage(page.id)">{{ page.title }}</button></div>
            </template>
          </div>
          <span class="target__hint">书签和组件会添加到这个页签</span>
        </div>
        <section class="market__panel ut-scroll" :aria-label="current.label">
          <MyBookmarks v-if="state.marketSection === 'bookmarks'" />
          <SiteRepo v-else-if="state.marketSection === 'site'" />
          <CustomSite v-else-if="state.marketSection === 'custom'" />
          <WidgetRepo v-else-if="state.marketSection === 'widget'" />
          <WallpaperRepo v-else />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask { --market-toolbar-height:0px; position:fixed; inset:0; top:var(--market-toolbar-height); display:grid; place-items:center; padding:32px; background:var(--ut-scrim); backdrop-filter:blur(var(--ut-scrim-blur)); z-index:50; }
body.admin-bar .mask { --market-toolbar-height:32px; }
.market { display:grid; grid-template-columns:224px minmax(0,1fr); width:min(1080px,100%); height:min(840px,calc(100dvh - 64px - var(--market-toolbar-height))); overflow:hidden; border:1px solid var(--ut-glass-line); border-radius:28px; background:var(--ut-glass-sheen),var(--ut-panel-glass); backdrop-filter:blur(36px) saturate(var(--ut-glass-saturate)); -webkit-backdrop-filter:blur(36px) saturate(var(--ut-glass-saturate)); box-shadow:var(--ut-glass-rim),var(--ut-shadow-lg); color:var(--ut-ink); font-size:13px; }
.market__side { display:flex; flex-direction:column; min-width:0; min-height:0; border-right:1px solid var(--ut-line); background:var(--ut-sidebar-glass); }
.market__brand { padding:28px 24px 22px; }
.market__brand > span,.market__eyebrow { color:var(--ut-ink-dim); font-size:11px; line-height:1.5; }
.market__brand h1 { margin:6px 0 0; font-size:25px; font-weight:650; letter-spacing:-.04em; line-height:1.25; }
.market__nav { flex:1; min-height:0; padding:0 14px 16px; }
.market__group { display:block; padding:10px 12px 7px; font-size:10px; color:var(--ut-ink-dim); }
.market__nav-item { position:relative; display:flex; align-items:center; gap:11px; width:100%; min-height:44px; padding:10px 12px; margin:2px 0; border:1px solid transparent; border-radius:10px; background:transparent; color:var(--ut-ink-dim); font-size:13px; text-align:left; line-height:1.4; transition:background var(--ut-dur-fast),color var(--ut-dur-fast); }
.market__nav-item > svg { width:18px; height:18px; flex-shrink:0; }
.market__nav-item:hover { background:var(--ut-fill-3); color:var(--ut-ink); }
.market__nav-item.is-on { color:var(--ut-accent); background:var(--ut-accent-weak); border-color:var(--ut-accent-line); font-weight:600; }
.market__nav-item.is-on::before { content:''; position:absolute; left:-7px; top:13px; bottom:13px; width:3px; border-radius:3px; background:var(--ut-accent); }
.market__chevron { margin-left:auto; font-size:18px; line-height:1; opacity:0; }
.is-on .market__chevron { opacity:1; }
.market__note { display:flex; align-items:center; gap:8px; margin:0; padding:18px 24px; border-top:1px solid var(--ut-line); color:var(--ut-ink-dim); font-size:11px; line-height:1.5; }
.market__note span { font-size:18px; color:var(--ut-accent); }
.market__main { display:flex; flex-direction:column; min-width:0; min-height:0; }
.market__head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:28px 32px 24px; border-bottom:1px solid var(--ut-line); }
.market__heading { min-width:0; flex:1; }
.market__heading h2 { margin:7px 0 8px; font-size:24px; font-weight:650; line-height:1.25; letter-spacing:-.03em; }
.market__heading p { margin:0; font-size:13px; color:var(--ut-ink-dim); line-height:1.65; }
.market__close { display:grid; place-items:center; flex-shrink:0; width:34px; height:34px; border:1px solid var(--ut-line); border-radius:11px; color:var(--ut-ink-dim); background:var(--ut-glass); font-size:13px; }
.market__close:hover { background:var(--ut-fill); color:var(--ut-ink); }
.market__panel { flex:1; min-width:0; min-height:0; overflow:auto; padding:24px 32px 32px; overscroll-behavior:contain; }
.target { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:14px 32px 0; }
.target__label { color:var(--ut-ink-dim); font-size:12px; }
.target__hint { color:var(--ut-ink-dim); font-size:11px; margin-left:auto; }
.picker { position:relative; min-width:0; max-width:100%; }
.picker__btn { min-width:0; max-width:100%; display:inline-flex; align-items:center; gap:14px; min-height:32px; padding:5px 10px; border:1px solid var(--ut-line); border-radius:9px; background:var(--ut-glass-thin); color:var(--ut-ink); font-size:12px; }
.picker__title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.picker__caret { flex-shrink:0; color:var(--ut-ink-dim); }
.picker__backdrop { position:fixed; inset:0; z-index:1; }
.picker__list { position:absolute; top:calc(100% + 6px); left:0; z-index:2; display:grid; gap:2px; min-width:150px; max-width:260px; max-height:260px; overflow:auto; padding:6px; border:1px solid var(--ut-line); border-radius:12px; background:var(--ut-panel-solid); box-shadow:var(--ut-shadow-md); }
.picker__item { padding:9px 12px; border-radius:7px; color:var(--ut-ink); font-size:12px; text-align:left; overflow-wrap:anywhere; }
.picker__item:hover { background:var(--ut-fill-3); }
.picker__item.is-on { background:var(--ut-accent-weak); color:var(--ut-accent); }
:deep(:is(button,input,select,textarea,a):focus-visible) { outline:2px solid var(--ut-accent); outline-offset:3px; }
@media(max-width:900px) and (min-width:701px) { .market { grid-template-columns:190px minmax(0,1fr); } .market__head { padding:24px; } .market__panel { padding:20px 24px 28px; } .target { padding-inline:24px; } }
@media(max-width:782px) { body.admin-bar .mask { --market-toolbar-height:46px; } }
@media(max-width:700px) {
  .mask { padding:10px; }
  .market { display:flex; flex-direction:column; height:calc(100dvh - 20px - var(--market-toolbar-height)); border-radius:22px; }
  .market__side { flex-shrink:0; border-right:0; border-bottom:1px solid var(--ut-line); }
  .market__brand,.market__group,.market__note { display:none; }
  .market__nav { display:flex; gap:5px; overflow-x:auto; padding:10px; }
  .market__nav-item { width:auto; flex-shrink:0; min-height:40px; gap:7px; margin:0; padding:9px 11px; white-space:nowrap; font-size:12px; }
  .market__nav-item > svg { width:16px; height:16px; }
  .market__chevron,.market__nav-item.is-on::before { display:none; }
  .market__main { flex:1; }
  .market__head { padding:18px 20px; gap:12px; }
  .market__heading h2 { font-size:23px; margin-top:0; }
  .market__eyebrow { display:none; }
  .market__heading p { font-size:12px; }
  .market__close { width:44px; height:44px; }
  .market__panel { padding:20px; }
  .target { padding:12px 20px 0; }
  .target__hint { display:none; }
}
@media(prefers-reduced-motion:reduce) { .market__nav-item { transition:none; } }
</style>


