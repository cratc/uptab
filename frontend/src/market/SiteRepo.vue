<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { state, loadSites, gotoSitesPage, addLibrarySite } from '../store.js'

/**
 * 网站仓库。只读 OneNav 的网址文章，插件不改那边一个字。
 *
 * 分类就是主题的网址分类，名字不写死，换站会跟着变。
 * 「全部」固定第一项；选一个顶级分类等于选它整棵子树。
 *
 * 列表按页走，不用滚动加载。滚动加载依赖哨兵进视口事件，哨兵没被观察上、
 * 或者事件撞上请求中都会被静默吞掉，用户只看到「继续往下滚」却滚不动。
 */
const search = ref('')
const root = ref(null)
const broken = ref(new Set())

let searchTimer = 0

const currentTerm = computed(() => state.sitesGroup.term)

const cats = computed(() => [{ id: 0, name: '全部' }].concat(state.categories))

// 页码条最多露出 7 个位置，首尾钉住，当前页左右各留一格，其余折叠成省略号。
const pageSlots = computed(() => {
  const total = state.sitesPages
  const cur = state.sitesPage

  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const slots = [1]
  const start = Math.max(2, Math.min(cur - 1, total - 3))
  const end = Math.min(total - 1, Math.max(cur + 1, 4))

  if (start > 2) {
    slots.push('gap-start')
  }

  for (let i = start; i <= end; i += 1) {
    slots.push(i)
  }

  if (end < total - 1) {
    slots.push('gap-end')
  }

  slots.push(total)

  return slots
})

onMounted(() => {
  if (!state.sites.length && !state.sitesLoading) {
    loadSites({ term: 0, search: '', page: 1 })
  }
})

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
})

function pickTerm(id) {
  if (id === currentTerm.value) {
    return
  }

  loadSites({ term: id, search: search.value.trim(), page: 1 })
  backToTop()
}

function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    loadSites({ term: state.sitesGroup.term, search: search.value.trim(), page: 1 })
    backToTop()
  }, 320)
}

function goPage(page) {
  gotoSitesPage(page)
  backToTop()
}

/** 翻页、换分类都从第一条开始看。面板才是滚动容器，不是这个组件自己。 */
function backToTop() {
  const scroller = root.value && root.value.closest('.market__panel')

  if (scroller) {
    scroller.scrollTop = 0
  }
}

function markBroken(siteId) {
  broken.value = new Set(broken.value).add(siteId)
}

/**
 * 加一条到墙上。
 *
 * 不去重：同一个网址想加几次加几次，也不统计有没有加过 ——
 * 卡片上的按钮一律是「＋ 添加」，不出现「再加一个」。
 */
function add(site) {
  if (state.busy) {
    return
  }

  addLibrarySite(site)
}
</script>

<template>
  <div ref="root" class="repo">
    <header class="repo__bar">
      <div class="repo__cats ut-scroll">
        <button
          v-for="cat in cats"
          :key="cat.id"
          class="cat"
          :class="{ 'is-on': cat.id === currentTerm }"
          type="button"
          @click="pickTerm(cat.id)"
        >
          {{ cat.name }}
        </button>
      </div>

      <input
        v-model="search"
        class="repo__search"
        type="text"
        placeholder="搜索网址"
        spellcheck="false"
        @input="onSearchInput"
      >
    </header>

    <p v-if="!state.libraryAvailable" class="hint">
      这台站点没有 OneNav 的网址库，网站仓库暂时是空的。
    </p>

    <p v-else-if="state.sitesLoading && !state.sites.length" class="hint">正在读网址库…</p>

    <p v-else-if="!state.sites.length" class="hint">
      {{ state.sitesGroup.search ? '没有匹配的网址。' : '这个分类下还没有网址。' }}
    </p>

    <template v-else>
      <div class="repo__grid" :class="{ 'is-busy': state.sitesLoading }">
        <article v-for="site in state.sites" :key="site.site_id" class="card">
          <div class="card__main">
            <span class="card__icon">
              <img
                v-if="site.icon && !broken.has(site.site_id)"
                :src="site.icon"
                alt=""
                loading="lazy"
                @error="markBroken(site.site_id)"
              >
              <span v-else class="card__glyph">{{ (site.title || '?').slice(0, 1) }}</span>
            </span>

            <div class="card__text">
              <p class="card__title">{{ site.title }}</p>
              <p class="card__desc">{{ site.desc || '—' }}</p>
            </div>
          </div>

          <button class="card__add" type="button" @click="add(site)">＋ 添加</button>
        </article>
      </div>

      <nav v-if="state.sitesPages > 1" class="pager">
        <button
          class="pager__step"
          type="button"
          :disabled="state.sitesPage <= 1 || state.sitesLoading"
          @click="goPage(state.sitesPage - 1)"
        >
          ‹ 上一页
        </button>

        <template v-for="slot in pageSlots" :key="slot">
          <span v-if="typeof slot !== 'number'" class="pager__gap">…</span>
          <button
            v-else
            class="pager__num"
            :class="{ 'is-on': slot === state.sitesPage }"
            type="button"
            :disabled="state.sitesLoading"
            @click="goPage(slot)"
          >
            {{ slot }}
          </button>
        </template>

        <button
          class="pager__step"
          type="button"
          :disabled="state.sitesPage >= state.sitesPages || state.sitesLoading"
          @click="goPage(state.sitesPage + 1)"
        >
          下一页 ›
        </button>
      </nav>

      <p class="hint">
        <template v-if="state.sitesLoading">正在读网址库…</template>
        <template v-else>一共 {{ state.sitesTotal }} 条</template>
      </p>
    </template>
  </div>
</template>

<style scoped>
  .repo__bar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
  }

  .repo__cats {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 6px;
    padding-bottom: 2px;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
  }

  .cat {
    flex: 0 0 auto;
    padding: 6px 14px;
    border: 1px solid transparent;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease), border-color var(--ut-dur) var(--ut-ease);
  }

  .cat:hover {
    color: var(--ut-ink);
    border-color: var(--ut-line);
  }

  .cat.is-on {
    background: #fff;
    color: var(--ut-ink);
    font-weight: 500;
    box-shadow: var(--ut-shadow-sm);
  }

  .repo__search {
    flex: 0 0 178px;
    padding: 7px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    background: var(--ut-fill);
    font-size: 12.5px;
    outline: none;
    transition: border-color var(--ut-dur) var(--ut-ease);
  }

  .repo__search:focus {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .repo__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    transition: opacity var(--ut-dur) var(--ut-ease);
  }

  /* 换页期间旧内容先淡下去，不然点完像没反应。 */
  .repo__grid.is-busy {
    opacity: 0.45;
    pointer-events: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 12px 10px;
    border: 1px solid var(--ut-line);
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.035);
    transition: border-color var(--ut-dur) var(--ut-ease), background var(--ut-dur) var(--ut-ease);
  }

  .card:hover {
    border-color: rgba(0, 132, 255, 0.35);
    background: var(--ut-fill);
  }

  .card__main {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .card__icon {
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 10px;
    background: #fff;
  }

  .card__icon img {
    width: 22px;
    height: 22px;
    object-fit: contain;
  }

  .card__glyph {
    color: var(--ut-primary);
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
  }

  .card__text {
    min-width: 0;
  }

  .card__title {
    margin: 0;
    overflow: hidden;
    color: var(--ut-ink);
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .card__desc {
    margin: 3px 0 0;
    overflow: hidden;
    color: var(--ut-ink-dim);
    font-size: 11.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .card__add {
    align-self: flex-end;
    padding: 5px 12px;
    border-radius: 999px;
    background: var(--ut-primary);
    color: #fff;
    font-size: 12px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .card__add:hover {
    background: var(--ut-accent-press);
  }

  .pager {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 16px;
  }

  .pager__num,
  .pager__step {
    min-width: 28px;
    height: 28px;
    padding: 0 9px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .pager__step {
    padding: 0 12px;
  }

  .pager__num:hover,
  .pager__step:hover:not(:disabled) {
    background: var(--ut-fill);
    color: var(--ut-ink);
  }

  .pager__num.is-on {
    background: var(--ut-primary);
    color: #fff;
    font-weight: 500;
  }

  .pager__step:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .pager__gap {
    min-width: 16px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    text-align: center;
  }

  .hint {
    margin: 14px 0 0;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    text-align: center;
  }
</style>
