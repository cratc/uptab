/** 网站市场的分页读取、面板状态及私有书签库提交。 */
import { getCurrentScope, onScopeDispose } from 'vue'

export function createMarketStore({ runtime, state, say, queueRetry }) {
  const SITES_PER_PAGE = 30
  const FRESH_MS = 60000
  const STALE_MS = 10 * 60000
  const cache = new Map()
  let sitesSeq = 0
  let categoriesSeq = 0
  let categoriesJob = null
  let sitesJob = null
  let prefetchJob = null
  let prefetchTimer = 0
  let disposed = false
  let versionEpoch = 0
  let displayedVersion = ''

  const keyOf = (params) => JSON.stringify([params.term, params.search, params.page])
  const paramsFor = (options = {}) => ({
    term: Math.max(0, Number(options.term ?? state.sitesGroup.term) || 0),
    search: String(options.search ?? state.sitesGroup.search).trim(),
    page: Math.max(1, Math.floor(Number(options.page) || 1)),
    per_page: SITES_PER_PAGE,
  })
  function cached(key) {
    const entry = cache.get(key)
    if (!entry || Date.now() - entry.time > STALE_MS || entry.version !== state.libraryVersion) { cache.delete(key); return null }
    cache.delete(key); cache.set(key, entry)
    return entry
  }
  function remember(key, data) {
    cache.delete(key)
    cache.set(key, { data, time: Date.now(), version: state.libraryVersion })
    while (cache.size > 24) cache.delete(cache.keys().next().value)
  }
  function acceptVersion(version) {
    if (!version) return
    if (state.libraryVersion && state.libraryVersion !== version) {
      cache.clear()
      state.categoriesUpdatedAt = 0
    }
    if (state.libraryVersion !== version) versionEpoch++
    state.libraryVersion = version
  }
  async function consistentRead(read, job) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = versionEpoch
      const result = await read()
      if (job.controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
      if ((attempt > 0 || started !== versionEpoch) && result.version && state.libraryVersion && result.version !== state.libraryVersion) {
        if (!attempt) continue
        throw new Error('网站仓库正在更新，请刷新重试')
      }
      return result
    }
  }
  function showSites(data, params, time) {
    state.sites = Array.isArray(data.items) ? data.items : []
    state.sitesTotal = Number(data.total) || 0
    state.sitesPage = Number(data.page) || params.page
    state.sitesPages = Number(data.pages) || 1
    state.sitesLoaded = true
    state.sitesUpdatedAt = time
    displayedVersion = data.version || state.libraryVersion
  }
  function canPrefetch() {
    const connection = globalThis.navigator?.connection
    return !disposed && !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType)
  }
  function stopPrefetch() {
    clearTimeout(prefetchTimer)
    prefetchJob?.controller.abort()
    prefetchJob = null
  }
  async function prefetch(params) {
    if (!canPrefetch() || sitesJob || prefetchJob || cached(keyOf(params))) return
    const job = { key: keyOf(params), controller: new AbortController() }
    prefetchJob = job
    const version = state.libraryVersion
    try {
      job.promise = runtime.api.librarySites(params, { signal: job.controller.signal })
      const data = await job.promise
      if (disposed || job.controller.signal.aborted || version !== state.libraryVersion || (state.libraryVersion && data.version && data.version !== state.libraryVersion)) return
      acceptVersion(data.version)
      remember(keyOf(params), data)
    } catch (_) { /* 预取失败由用户实际访问时重试。 */ }
    finally { if (prefetchJob === job) prefetchJob = null }
  }
  function scheduleNext(params) {
    clearTimeout(prefetchTimer)
    if (!state.marketOpen || state.marketSection !== 'site' || params.page >= state.sitesPages || !canPrefetch()) return
    prefetchTimer = setTimeout(() => prefetch({ ...params, page: params.page + 1 }), 700)
  }
  function prepareMarket() {
    if (!canPrefetch()) return
    const params = paramsFor({ page: state.sitesPage || 1 })
    clearTimeout(prefetchTimer)
    prefetchTimer = setTimeout(() => prefetch(params), 150)
  }

  function openMarket(section) {
    state.marketSection = section || 'site'
    state.marketOpen = true

    if (!state.marketPageId || !state.pages.some((page) => page.id === state.marketPageId)) {
      state.marketPageId = state.currentPageId
    }

    if (state.marketSection === 'site') loadCategories()
  }

  function closeMarket() {
    state.marketOpen = false
    state.busy = false
    cancelReads()
  }

  function cancelReads() {
    sitesSeq++
    categoriesSeq++
    sitesJob?.controller.abort()
    categoriesJob?.controller.abort()
    sitesJob = null
    categoriesJob = null
    state.sitesLoading = false
    state.sitesRefreshing = false
    state.categoriesLoading = false
    state.categoriesRefreshing = false
    stopPrefetch()
  }

  function setMarketSection(section) {
    state.marketSection = section
    if (section === 'site') loadCategories()
    else cancelReads()

    if (section === 'custom') {
      state.marketPageId = state.marketPageId || state.currentPageId
    }
  }

  /* ---------- 极光市场：网站仓库 ---------- */

  function loadCategories({ force = false } = {}) {
    if (disposed) return Promise.resolve(false)
    if (categoriesJob && !force) return categoriesJob.promise
    if (!force && state.categoriesLoaded && Date.now() - state.categoriesUpdatedAt < FRESH_MS) return Promise.resolve(true)
    categoriesJob?.controller.abort()
    const seq = ++categoriesSeq
    const job = { controller: new AbortController() }
    categoriesJob = job
    state.categoriesLoading = !state.categoriesLoaded
    state.categoriesRefreshing = state.categoriesLoaded
    state.categoriesError = ''
    job.promise = (async () => {
      try {
        const res = await consistentRead(() => runtime.api.libraryCategories({ signal: job.controller.signal, force }), job)
        if (seq !== categoriesSeq || disposed) return false
        acceptVersion(res.version)
        state.categories = Array.isArray(res.categories) ? res.categories : []
        state.libraryAvailable = res.available !== false
        state.categoriesLoaded = true
        state.categoriesUpdatedAt = Date.now()
        return true
      } catch (err) {
        if (seq === categoriesSeq && !job.controller.signal.aborted && !disposed) state.categoriesError = err.message || '分类没读出来'
        return false
      } finally {
        if (seq === categoriesSeq && !disposed) {
          state.categoriesLoading = false; state.categoriesRefreshing = false; categoriesJob = null
          if (!state.categoriesError && state.marketOpen && state.marketSection === 'site' && state.sitesLoaded && displayedVersion && displayedVersion !== state.libraryVersion && !sitesJob) loadSites({ page: state.sitesPage, force: true })
        }
      }
    })()
    return job.promise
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
  function loadSites(options = {}) {
    if (disposed) return Promise.resolve(false)
    const params = paramsFor(options)
    const key = keyOf(params)
    if (sitesJob?.key === key && !options.force) return sitesJob.promise
    sitesJob?.controller.abort()
    const warming = !options.force && prefetchJob?.key === key ? prefetchJob : null
    if (warming) prefetchJob = null
    stopPrefetch()
    const seq = ++sitesSeq
    const samePage = params.term === state.sitesGroup.term && params.search === state.sitesGroup.search && params.page === state.sitesPage
    const entry = cached(key)
    state.sitesGroup = { term: params.term, search: params.search }
    state.sitesPage = params.page
    state.sitesError = ''
    if (entry) showSites(entry.data, params, entry.time)
    else if (!samePage || (state.sitesUpdatedAt && Date.now() - state.sitesUpdatedAt > STALE_MS)) { state.sites = []; state.sitesLoaded = false; state.sitesTotal = 0; state.sitesPages = 0; state.sitesUpdatedAt = 0 }
    if (entry && !options.force && Date.now() - entry.time < FRESH_MS) {
      sitesJob = null
      state.sitesLoading = false; state.sitesRefreshing = false
      scheduleNext(params)
      return Promise.resolve(true)
    }
    state.sitesLoading = !state.sitesLoaded
    state.sitesRefreshing = state.sitesLoaded
    const job = { key, controller: warming?.controller || new AbortController() }
    sitesJob = job
    let warmRead = warming?.promise
    job.promise = (async () => {
      try {
        const res = await consistentRead(() => {
          const pending = warmRead
          warmRead = null
          return pending || runtime.api.librarySites(params, { signal: job.controller.signal, force: !!options.force })
        }, job)
        if (seq !== sitesSeq || disposed) return false
        acceptVersion(res.version)
        showSites(res, params, Date.now())
        remember(key, res)
        return true
      } catch (err) {
        if (seq === sitesSeq && !job.controller.signal.aborted && !disposed) state.sitesError = err.message || '网址没读出来'
        return false
      } finally {
        if (seq === sitesSeq && !disposed) {
          state.sitesLoading = false; state.sitesRefreshing = false; sitesJob = null
          if (!state.sitesError) scheduleNext(params)
          if (!state.sitesError && state.marketOpen && state.marketSection === 'site' && state.categoriesLoaded && !state.categoriesUpdatedAt && !categoriesJob) loadCategories({ force: true })
        }
      }
    })()
    return job.promise
  }

  /** 翻页。条件不变，只换页码。 */
  function gotoSitesPage(page) {
    const target = Math.max(1, Math.min(Number(page) || 1, state.sitesPages || 1))

    if (target === state.sitesPage && !state.sitesError) {
      return
    }

    return loadSites({ term: state.sitesGroup.term, search: state.sitesGroup.search, page: target })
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

  if (getCurrentScope()) onScopeDispose(() => {
    disposed = true
    sitesSeq++; categoriesSeq++
    sitesJob?.controller.abort(); categoriesJob?.controller.abort()
    stopPrefetch(); cache.clear()
  })

  return { openMarket, closeMarket, setMarketSection, prepareMarket, loadCategories, loadSites, gotoSitesPage, submitToUserlib }
}
