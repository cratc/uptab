<script setup>
import { computed, ref } from 'vue'
import { state, closeMarket, setMarketSection, marketPage, loadSites } from '../store.js'
import MyBookmarks from './MyBookmarks.vue'
import SiteRepo from './SiteRepo.vue'
import CustomSite from './CustomSite.vue'
import WidgetRepo from './WidgetRepo.vue'
import WallpaperRepo from './WallpaperRepo.vue'

/**
 * 极光市场。同一块面板，左侧切换，右侧换内容。
 * 记录里的第五项「脚本程序」不做，所以这里只有四项。
 * 面板留出上方与右侧：时钟、搜索框、右侧页签都还在。
 */
const SECTIONS = [
  { id: 'bookmarks', label: '我的书签' },
  { id: 'site', label: '网站仓库' },
  { id: 'custom', label: '自定义网站' },
  { id: 'widget', label: '小组件' },
  { id: 'wallpaper', label: '壁纸' },
]

const pageOpen = ref(false)

const targetTitle = computed(() => (marketPage.value ? marketPage.value.title : '主页'))

function pickSection(id) {
  setMarketSection(id)

  // 从别的页切回来时不重拉，保留上次的分类与滚动位置。
  if (id === 'site' && !state.sites.length && !state.sitesLoading) {
    loadSites({ term: state.sitesGroup.term, search: state.sitesGroup.search })
  }
}

function pickPage(id) {
  state.marketPageId = id
  pageOpen.value = false
}
</script>

<template>
  <div v-if="state.marketOpen" class="mask" @click.self="closeMarket">
    <div class="market" v-dialog-focus="closeMarket" role="dialog" aria-modal="true" aria-label="内容市场">
      <header class="market__head">
        <div v-if="state.marketSection !== 'wallpaper'" class="target">
          <span class="target__label">添加到</span>

          <div class="picker">
            <button class="picker__btn" type="button" @click="pageOpen = !pageOpen">
              {{ targetTitle }}
              <span class="picker__caret">▾</span>
            </button>

            <template v-if="pageOpen">
              <div class="picker__backdrop" @click="pageOpen = false" />

              <div class="picker__list">
                <button
                  v-for="page in state.pages"
                  :key="page.id"
                  class="picker__item"
                  :class="{ 'is-on': page.id === state.marketPageId }"
                  type="button"
                  @click="pickPage(page.id)"
                >
                  {{ page.title }}
                </button>
              </div>
            </template>
          </div>
        </div>

        <p v-else class="target__label">壁纸应用到整个桌面</p>

        <button class="market__close" type="button" title="关闭" @click="closeMarket">✕</button>
      </header>

      <div class="market__body">
        <nav class="market__nav">
          <button
            v-for="item in SECTIONS"
            :key="item.id"
            class="market__nav-item"
            :class="{ 'is-on': item.id === state.marketSection }"
            type="button"
            @click="pickSection(item.id)"
          >
            {{ item.label }}
          </button>
        </nav>

        <section class="market__panel ut-scroll">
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
  /*
   * 上内边距原来 25vh（面板最高 = 75vh − 40px），用户要「再高一点」→ 收到 16vh，
   * 面板能有 84vh − 40px。下边距与左右不动（右下要让开右侧页签栏）。
   */
  .mask {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 16vh 108px 40px 32px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 50;
  }

  .market {
    display: flex;
    flex-direction: column;
    width: min(1000px, 100%);
    min-height: 380px;
    max-height: 100%;
    overflow: hidden;
    border: 1px solid var(--ut-line);
    border-radius: 22px;
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-lg);
  }

  .market__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--ut-line);
  }

  .target {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .target__label {
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  .picker {
    position: relative;
  }

  .picker__btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    background: var(--ut-fill-3);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), background var(--ut-dur) var(--ut-ease);
  }

  .picker__btn:hover {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .picker__caret {
    color: var(--ut-ink-dim);
    font-size: 11px;
  }

  .picker__backdrop {
    position: fixed;
    inset: 0;
    z-index: 1;
  }

  .picker__list {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 2;
    display: grid;
    gap: 2px;
    min-width: 150px;
    max-height: 260px;
    overflow: auto;
    padding: 6px;
    border: 1px solid var(--ut-line);
    border-radius: 14px;
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-glass);
  }

  .picker__item {
    padding: 9px 12px;
    border-radius: 9px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: left;
    white-space: nowrap;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .picker__item:hover {
    background: var(--ut-fill);
    color: var(--ut-ink);
  }

  .picker__item.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .market__close {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 15px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .market__close:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .market__body {
    flex: 1;
    display: grid;
    grid-template-columns: 172px 1fr;
    min-height: 0;
  }

  .market__nav {
    display: grid;
    align-content: start;
    gap: 3px;
    padding: 14px 12px;
    border-right: 1px solid var(--ut-line);
    background: var(--ut-bg-0);
  }

  .market__nav-item {
    padding: 10px 14px;
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 13.5px;
    text-align: left;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .market__nav-item:hover {
    background: var(--ut-fill-3);
    color: var(--ut-ink);
  }

  .market__nav-item.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .market__panel {
    min-height: 0;
    padding: 16px 20px 20px;
  }
@media(max-width:768px){.mask{padding:12px 12px max(12px,env(safe-area-inset-bottom));height:100dvh}.market{width:100%;min-height:0;max-height:100%;height:100%;border-radius:16px}.market__body{display:flex;flex-direction:column;min-height:0}.market__nav{display:flex;flex-direction:row;overflow-x:auto;flex-shrink:0;gap:6px;padding:10px;border-right:0;border-bottom:1px solid var(--ut-line)}.market__nav-item{flex-shrink:0;white-space:nowrap;min-height:44px}.market__panel{min-width:0;min-height:0;padding:14px;flex:1;overflow:auto}.market__head{padding:12px}.market__close{width:44px;height:44px}.picker__list{max-width:80vw}}
</style>
