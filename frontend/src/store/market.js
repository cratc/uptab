/** 网站市场的分页读取、面板状态及私有书签库提交。 */

export function createMarketStore({ runtime, state, say, queueRetry }) {
  // 网站仓库一屏三列，每页正好十行。翻页取代滚动加载：滚动那条路
  // 只要哨兵没被观察上、或在 loading 时擦肩而过，就永久卡死不回头。
  const SITES_PER_PAGE = 30

  // 列表请求的批次号。切分类、换搜索词、翻页都可能连着发好几次，
  // 只认最后一次的回应，先发的晚到了就丢掉，免得旧结果盖掉新结果。
  let sitesSeq = 0

  function openMarket(section) {
    state.marketSection = section || 'site'
    state.marketOpen = true

    if (!state.marketPageId || !state.pages.some((page) => page.id === state.marketPageId)) {
      state.marketPageId = state.currentPageId
    }

    loadCategories()
  }

  function closeMarket() {
    state.marketOpen = false
    state.busy = false
  }

  function setMarketSection(section) {
    state.marketSection = section

    if (section === 'custom') {
      state.marketPageId = state.marketPageId || state.currentPageId
    }
  }

  /* ---------- 极光市场：网站仓库 ---------- */

  async function loadCategories() {
    if (state.categories.length || state.categoriesLoading) {
      return
    }

    state.categoriesLoading = true

    try {
      const res = await runtime.api.libraryCategories()
      state.categories = Array.isArray(res.categories) ? res.categories : []
      state.libraryAvailable = res.available !== false
    } catch (err) {
      say(err.message || '分类没读出来')
    } finally {
      state.categoriesLoading = false
    }
  }

  /**
   * 读一页网址。
   *
   * 要么换条件（term / search 变了，回到第 1 页），要么翻页（指定 page），
   * 不会把几批结果拼在一起 —— 页码就是真相，翻到哪页显示哪页。
   *
   * 这里不再用 loading 早退挡请求：早退会让「点了没反应」变成常态，
   * 改成批次号，晚到的旧回应自己作废。
   */
  async function loadSites(options = {}) {
    const term = options.term === undefined ? state.sitesGroup.term : Number(options.term)
    const search = options.search === undefined ? state.sitesGroup.search : String(options.search)
    const page = Math.max(1, Number(options.page) || 1)

    const seq = ++sitesSeq
    state.sitesLoading = true

    try {
      const res = await runtime.api.librarySites({ term, search, page, per_page: SITES_PER_PAGE })

      if (seq !== sitesSeq) {
        return
      }

      state.sites = Array.isArray(res.items) ? res.items : []
      state.sitesTotal = Number(res.total) || 0
      state.sitesPage = Number(res.page) || page
      state.sitesPages = Number(res.pages) || 1
      state.sitesGroup = { term, search }
    } catch (err) {
      if (seq !== sitesSeq) {
        return
      }

      say(err.message || '网址没读出来')
    } finally {
      if (seq === sitesSeq) {
        state.sitesLoading = false
      }
    }
  }

  /** 翻页。条件不变，只换页码。 */
  function gotoSitesPage(page) {
    const target = Math.max(1, Math.min(Number(page) || 1, state.sitesPages || 1))

    if (target === state.sitesPage) {
      return
    }

    loadSites({ term: state.sitesGroup.term, search: state.sitesGroup.search, page: target })
  }

  /* ---------- 私有书签库 ---------- */

  /**
   * 把一枚书签存进自己的私有书签库。
   *
   * 库只写不读，前端没有浏览入口；重复的网址后端会挡回来。
   */
  async function submitToUserlib(item) {
    if (!item || state.busy) {
      return false
    }

    state.busy = true

    try {
      const res = await runtime.api.submitUserlib({ item_id: Number(item.id) })
      const saved = (res && res.item) || {}
      say(`已存入我的书签库「${saved.title || item.title}」`)

      return true
    } catch (err) {
      say(err.message || '没能存入书签库')
      queueRetry('存入书签库', () => submitToUserlib(item), err, { replay: 'create' })

      return false
    } finally {
      state.busy = false
    }
  }

  return { openMarket, closeMarket, setMarketSection, loadCategories, loadSites, gotoSitesPage, submitToUserlib }
}
