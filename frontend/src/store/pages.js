/** 页签操作、选择和本机滚动记忆。 */
import { watch } from 'vue'
import { iconForIndex } from '../data/categoryIcons.js'
import { computed } from 'vue'

export function createPagesStore({ runtime, state, say, clearFailure, queueRetry }) {
  /* ---------- 刷新记住：滚动位置与当前页签 ---------- */

  /**
   * 这两样纯属本机观感，只放 localStorage —— 不落库，也不跟着账号跨设备同步。
   * 键里带用户 id，同一个浏览器换账号登录时不至于互相串。
   * 隐私模式下 localStorage 会抛异常，全部静默降级，不影响正常使用。
   */
  const SCROLL_KEY = 'scroll'

  const LAST_PAGE_KEY = 'lastPage'

  function storageKey(name) {
    const uid = (state.user && state.user.id) || 0

    return `uptab.${uid}.${name}`
  }

  function readStore(key) {
    try {
      const raw = localStorage.getItem(storageKey(key))

      return raw ? JSON.parse(raw) : null
    } catch (err) {
      return null
    }
  }

  function writeStore(key, value) {
    try {
      localStorage.setItem(storageKey(key), JSON.stringify(value))
    } catch (err) {
      // 存不进去就算了，不该因此打扰用户
    }
  }

  /** 刷新后该落在哪一页。记住的那页被删掉了就退回第一页。 */
  function bootPageId() {
    if (!state.pages.length) {
      return 0
    }

    if (state.settings.remember_scroll === false) {
      return state.pages[0].id
    }

    const saved = Number(readStore(LAST_PAGE_KEY))

    return state.pages.some((one) => Number(one.id) === saved) ? saved : state.pages[0].id
  }

  /** 记住当前在哪一页。 */
  function rememberPage(id) {
    if (state.settings.remember_scroll === false) {
      return
    }

    writeStore(LAST_PAGE_KEY, Number(id) || 0)
  }

  /**
   * 当前页一变就记下来。
   *
   * 挂成 watch 而不是在每个调用点各写一遍：切页、新建分类、删页、导入之后都会
   * 改 currentPageId，漏掉任何一处都会出现「刷新回到别的页」。boot 设初值时也会
   * 走一次，写的是同一个值，无害。
   */
  watch(() => state.currentPageId, (id) => rememberPage(id))

  /**
   * 记下滚动位置。默认记在当前页名下；换页那一刻上一页已经不是「当前页」了，
   * 所以调用方可以把旧页 id 显式传进来，免得记到新页头上。
   */
  function saveScrollTop(top, pageId) {
    if (state.settings.remember_scroll === false) {
      return
    }

    const pid = Number(pageId) || state.currentPageId

    if (!pid) {
      return
    }

    const map = readStore(SCROLL_KEY)
    const out = map && typeof map === 'object' ? map : {}

    out[pid] = Math.max(0, Math.round(Number(top) || 0))
    writeStore(SCROLL_KEY, out)
  }

  /** 取当前页上次的滚动位置。没记住过、或开关关掉了，都回 0（即回到顶部）。 */
  function restoreScrollTop() {
    if (state.settings.remember_scroll === false) {
      return 0
    }

    const map = readStore(SCROLL_KEY)

    if (!map || typeof map !== 'object') {
      return 0
    }

    return Math.max(0, Number(map[state.currentPageId]) || 0)
  }

  /* ---------- 选中与面板 ---------- */

  function selectPage(id) {
    state.currentPageId = id
    rememberPage(id)

    // 目标页跟着当前页走，除非用户自己在市场里挑过别的页。
    if (!state.marketOpen) {
      state.marketPageId = id
    }
  }

  /* ---------- 页签（分类） ---------- */

  /**
   * 打开「添加分类 / 编辑分类」弹窗。
   * 给 id 就是编辑那一条（名称与图标预填），不给就是新建。
   *
   * 新建时默认图标挑「按顺序轮到的那个」而不是死认第一个 ——
   * 连着建几页不至于整排一个样；想换就点九宫格里的任意一个，或按「随机图标」。
   */
  function openPageDialog(id) {
    const wanted = Number(id) || 0
    const index = wanted ? state.pages.findIndex((one) => Number(one.id) === wanted) : state.pages.length
    const page = index >= 0 ? state.pages[index] : null

    state.pageDialog = {
      open: true,
      id: page ? Number(page.id) : 0,
      title: page ? String(page.title || '') : '',
      icon: page && page.icon ? String(page.icon) : iconForIndex(index < 0 ? 0 : index),
    }
  }

  function closePageDialog() {
    state.pageDialog = { ...state.pageDialog, open: false }
  }

  /**
   * 弹窗点「确定」。有 id 就改那一条，没有就新建一条。
   * 新建完直接切过去 —— 建了不露脸，用户还得自己找。
   */
  async function savePageDialog(title, icon, pageId = state.pageDialog.id) {
    const name = String(title || '').trim()
    const id = Number(pageId) || 0
    const wantIcon = String(icon || '')

    if (!name) {
      say('分类名称不能为空')

      return false
    }

    if (state.busy) {
      return false
    }

    state.busy = true

    try {
      const res = id
        ? await runtime.api.updatePage(id, { title: name, icon: wantIcon })
        : await runtime.api.createPage({ title: name, icon: wantIcon })

      if (res && res.pages) {
        state.pages = res.pages
      }

      if (!id && res && res.page) {
        // 走 selectPage：它会一并处理「记住这一页」与目标页同步
        selectPage(res.page.id)
      }

      closePageDialog()
      clearFailure('page:' + (id || JSON.stringify([name, wantIcon])))
      say(id ? '已保存分类' : '已新建分类')

      return true
    } catch (err) {
      say(err.message || '没能保存分类')
      queueRetry(id ? '编辑分类' : '新建分类', () => savePageDialog(name, wantIcon, id), err, { replay: id ? 'safe' : 'create', key: 'page:' + (id || JSON.stringify([name, wantIcon])) })

      return false
    } finally {
      state.busy = false
    }
  }

  async function movePage(id, dir) {
    if (state.busy) {
      return false
    }

    state.busy = true

    try {
      const res = await runtime.api.movePage(id, dir)

      if (res && res.pages) {
        state.pages = res.pages
      }

      return true
    } catch (err) {
      say(err.message || '没能移动')
      queueRetry('移动页签', () => movePage(id, dir), err, { replay: 'review' })

      return false
    } finally {
      state.busy = false
    }
  }

  async function deletePage(id) {
    if (state.busy) {
      return false
    }

    const wanted = Number(id)

    state.busy = true

    try {
      const res = await runtime.api.deletePage(wanted)
      const removed = new Set(((res && res.removed) || []).map(Number))

      state.items = state.items.filter((one) => !removed.has(Number(one.id)))

      if (res && res.pages) {
        state.pages = res.pages
      }

      if (!state.pages.some((one) => Number(one.id) === Number(state.currentPageId))) {
        state.currentPageId = state.pages.length ? state.pages[0].id : 0
      }

      if (!state.pages.some((one) => Number(one.id) === Number(state.marketPageId))) {
        state.marketPageId = state.currentPageId
      }

      say('已删除页签')

      return true
    } catch (err) {
      say(err.message || '没能删除页签')
      queueRetry('删除页签', () => deletePage(wanted), err)

      return false
    } finally {
      state.busy = false
    }
  }

  /** 滚轮翻页。到头时不循环就直接不动。 */
  function goPage(step) {
    const pages = state.pages

    if (pages.length < 2) {
      return
    }

    const at = pages.findIndex((one) => Number(one.id) === Number(state.currentPageId))
    let next = at + step

    if (next < 0 || next >= pages.length) {
      if (!state.settings.page_cycle) {
        return
      }

      next = (next + pages.length) % pages.length
    }

    selectPage(pages[next].id)
  }

  /* ---------- 派生 ---------- */

  const currentPage = computed(
    () => state.pages.find((page) => page.id === state.currentPageId) || null
  )

  const marketPage = computed(
    () => state.pages.find((page) => page.id === state.marketPageId) || currentPage.value
  )

  return {
    rememberPage, saveScrollTop, restoreScrollTop, selectPage, openPageDialog, closePageDialog,
    savePageDialog, movePage, deletePage, goPage, currentPage, marketPage, bootPageId,

  }
}
