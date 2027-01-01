/** 主动检查主站来源，只有确认选中的字段才更新个人副本。 */
export function createLibrarySourceStore({ runtime, state, say }) {
  let sequence = 0, scope = null
  const identity = () => `${runtime.dataEpoch}:${runtime.sessionEpoch}:${state.user?.id || 0}`
  const find = id => [...state.items, ...state.dock].find(item => Number(item.id) === Number(id))
  const fingerprint = item => JSON.stringify([item.source, item.site_id, item.title, item.url, item.icon, item.payload || {}])
  const belongs = current => scope === current && current.identity === identity() && current.api === runtime.api

  function closeLibrarySource() {
    if (state.librarySource?.saving) return
    sequence++; scope = null; state.librarySource = null
  }

  async function checkLibrarySource(item) {
    if (state.librarySource?.saving || !item || item.source !== 'library' || !(Number(item.site_id) > 0)) return false
    const target = find(item.id)
    if (!target || target.source !== 'library') return false
    const seq = ++sequence
    const current = { identity: identity(), api: runtime.api, itemId: target.id, fingerprint: fingerprint(target) }
    scope = current
    state.librarySource = { itemId: target.id, current: JSON.parse(JSON.stringify(target)), site: null, loading: true, saving: false, error: '' }
    const view = state.librarySource
    try {
      const response = await (runtime.remoteApi || current.api).librarySite(Number(target.site_id))
      if (seq !== sequence || !belongs(current)) return false
      if (!response?.site || Number(response.site.site_id) !== Number(target.site_id)) throw new Error('主站没有返回这条网站，请重试')
      view.site = response.site
      return true
    } catch (error) {
      if (seq === sequence && belongs(current)) view.error = error.message || '无法读取主站来源'
      return false
    } finally {
      if (seq === sequence && belongs(current)) view.loading = false
    }
  }

  async function applyLibrarySource(fields) {
    const current = scope, view = state.librarySource
    if (!current || !view?.site || view.loading || view.saving || state.busy) return false
    if (!belongs(current)) { closeLibrarySource(); say('账号或数据已变化，请重新检查来源'); return false }
    const target = find(current.itemId)
    if (!target || fingerprint(target) !== current.fingerprint) { view.error = '这条书签已发生变化，请重新检查来源后再更新'; return false }
    const selected = new Set(Array.isArray(fields) ? fields : [])
    const patch = {}
    for (const field of ['title', 'url', 'icon']) {
      if (selected.has(field)) patch[field] = String(view.site[field] || '')
    }
    if (selected.has('desc')) patch.payload = { ...(target.payload || {}), desc: String(view.site.desc || '') }
    if (!Object.keys(patch).length) { view.error = '请先选择要更新的字段'; return false }
    if (patch.title === '' || patch.url === '') { view.error = '主站名称或网址为空，无法应用这些字段'; return false }
    view.saving = true; view.error = ''; state.busy = true
    try {
      const response = await current.api.updateItem(target.id, patch)
      if (!belongs(current)) return false
      if (!response?.item || Number(response.item.id) !== Number(target.id)) throw new Error('更新结果尚未确认，请刷新核对书签')
      const latest = find(target.id)
      if (latest && fingerprint(latest) !== current.fingerprint) { view.error = '保存期间书签已变化，请刷新核对当前内容'; return false }
      for (const rows of [state.items, state.dock]) {
        const index = rows.findIndex(item => Number(item.id) === Number(target.id))
        if (index >= 0) rows[index] = response.item
      }
      state.librarySource = null; scope = null; sequence++
      say('已更新选中的来源字段')
      return true
    } catch (error) {
      if (belongs(current)) view.error = error.message || '来源更新失败，请核对后重试'
      return false
    } finally {
      view.saving = false
      if (current.identity === identity() && current.api === runtime.api) state.busy = false
    }
  }

  return { checkLibrarySource, closeLibrarySource, applyLibrarySource }
}
