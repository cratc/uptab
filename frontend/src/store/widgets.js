/** 组件创建、配置与运行数据，包含热榜来源设置。 */
import { reactive } from 'vue'
import { computed } from 'vue'
import { readOverrides } from '../data/hotSources.js'
import { enabledSources } from '../data/hotSources.js'
import { isSourceOn } from '../data/hotSources.js'
import { withOverride } from '../data/hotSources.js'

export function createWidgetsStore({ runtime, state, createItem, targetPageId, itemById, applyPatch, clearFailure, say, queueRetry, setSetting }) {
  /* ---------- 组件 ---------- */

  /**
   * 加一个组件磁贴。
   *
   * 尺寸与初始设置来自组件自己的说明（widgets/ 目录里那份），这里不判断是哪个组件，
   * 后端也只认 payload 里的 widget_type，不认识别的。
   */
  async function addWidget(widget, size) {
    if (!widget || !widget.type || state.busy) {
      return false
    }

    const first = (widget.sizes && widget.sizes[0]) || { w: 1, h: 1 }

    return createItem(
      {
        kind: 'widget',
        source: 'private',
        title: widget.label,
        page_id: targetPageId(),
        w: Number(size && size.w) || Number(first.w) || 1,
        h: Number(size && size.h) || Number(first.h) || 1,
        payload: {
          widget_type: widget.type,
          config: { ...(widget.defaults || {}) },
        },
      },
      widget.label
    )
  }

  /** 市场卡片上的「已添加人数」。 */
  async function loadWidgetCounts() {
    try {
      const res = await runtime.api.widgetStats()
      state.widgetCounts = (res && res.counts) || {}
    } catch (err) {
      state.widgetCounts = {}
    }
  }

  /** 运行数据按「类型 + 设置」缓存在内存里，同一份设置只拉一次。 */
  function dataKey(type, config) {
    const c = config || {}

    return `${type}|${JSON.stringify(Object.fromEntries(Object.entries(c).sort(([a],[b]) => a.localeCompare(b))))}`
  }

  function widgetDataOf(tile) {
    const payload = (tile && tile.payload) || {}
    const type = payload.widget_type || ''

    return state.widgetData[dataKey(type, payload.config || {})] || null
  }

  /**
   * 拉组件的运行数据。拉不到就记在 error 上，由组件自己显示失败，不弹红字。
   */
  async function loadWidgetData(type, config = {}, force = false) {
    const key = dataKey(type, config)
    const hit = state.widgetData[key]

    if (!force && hit && (hit.loading || hit.items.length || hit.error)) {
      return hit
    }

    const box = reactive({ ...hit, loading: true, error: '', items: hit?.items || [], label: hit?.label || '', updated: hit?.updated || '' })
    state.widgetData[key] = box

    try {
      const res = await runtime.api.widgetData(type, config)

      if (res && res.ok !== false && Array.isArray(res.items)) {
        Object.assign(box, res)
        box.items = res.items
        box.label = res.label || ''
        box.updated = res.updated || ''
      } else {
        box.stale = !!box.items.length
        box.error = (res && res.message) || '没能取到数据'
      }
    } catch (err) {
      box.stale = !!box.items.length
      box.error = err.message || '没能取到数据'
    } finally {
      box.loading = false
    }

    return box
  }

  /** 组件的设置弹窗。 */
  function openWidgetSettings(id) {
    state.widgetEditId = Number(id) || 0
  }

  function closeWidgetSettings() {
    state.widgetEditId = 0
  }

  const widgetEditTarget = computed(() =>
    state.widgetEditId ? itemById(state.widgetEditId) : null
  )

  /**
   * 存组件的设置。改完把旧的那份运行数据丢掉，下次重新拉。
   */
  async function saveWidgetConfig(item, config) {
    if (!item || state.busy) {
      return false
    }

    const payload = item.payload || {}
    const oldKey = dataKey(payload.widget_type || '', payload.config || {})

    state.busy = true

    try {
      const res = await runtime.api.updateItem(item.id, {
        payload: { widget_type: payload.widget_type, config: { ...(config || {}) } },
      })

      applyPatch(res)
      clearFailure('widgetConfig:' + item.id)
      delete state.widgetData[oldKey]
      state.widgetEditId = 0
      say('已保存')

      return true
    } catch (err) {
      say(err.message || '没能保存')
      queueRetry('保存组件设置', () => saveWidgetConfig(item, config), err, { key: 'widgetConfig:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  /* ---------- 热榜来源 ---------- */

  /**
   * 来源清单（管理员在后台维护的）。只读，用户改不了这个列表，
   * 只能改自己那一份开关，见 setHotSourceOn。
   */
  async function loadHotSources(force = false) {
    if (state.hotSources.length && !force) {
      return state.hotSources
    }

    if (state.hotSourcesLoading) {
      return state.hotSources
    }

    state.hotSourcesLoading = true

    try {
      const res = await runtime.api.hotSources()
      state.hotSources = Array.isArray(res.sources) ? res.sources : []
    } catch (err) {
      // 拉不到就是空列表，热榜组件那边会显示「没有可用的来源」。
      state.hotSources = []
    } finally {
      state.hotSourcesLoading = false
    }

    return state.hotSources
  }

  /** 用户改过的那几个（{slug: 0|1}）。 */
  const hotOverrides = computed(() => readOverrides(state.settings))

  /** 开着的来源，顺序照后台排的来。热榜组件的 tab 用它。 */
  const hotEnabledSources = computed(() => enabledSources(state.hotSources, hotOverrides.value))

  /** 某个源当前开着没有。设置页每一行的开关读它。 */
  function hotSourceOn(slug) {
    const one = state.hotSources.find((item) => String(item.slug) === String(slug))

    return one ? isSourceOn(one, readOverrides(state.settings)) : false
  }

  /** 开关一个源。改完跟后台默认一致就自动抹掉这笔记录。 */
  function setHotSourceOn(slug, on) {
    const one = state.hotSources.find((item) => String(item.slug) === String(slug))

    if (!one) {
      return
    }

    setSetting('hot_override', JSON.stringify(withOverride(readOverrides(state.settings), one, on)))
  }

  return {
    addWidget, loadWidgetCounts, widgetDataOf, loadWidgetData, openWidgetSettings, closeWidgetSettings,
    widgetEditTarget, saveWidgetConfig, loadHotSources, hotOverrides, hotEnabledSources, hotSourceOn,
    setHotSourceOn,

  }
}
