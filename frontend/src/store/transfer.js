/** 导入导出；覆盖导入成功后失效旧任务并替换页面数据。 */

export function createTransferStore({ runtime, state, say, resetNoteJobs, queueRetry }) {
  /* ---------- 导入导出 ---------- */

  function stamp() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')

    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
  }

  /**
   * 导出整墙：页、磁贴、笔记。外观设置不在里面。
   */
  async function exportData() {
    if (state.busy) {
      return false
    }

    state.busy = true

    try {
      const data = await runtime.api.exportData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = href
      link.download = `uptab-nav-${stamp()}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(href)

      const pages = (data.pages || []).length
      const items = (data.items || []).length
      say(`已导出 ${pages} 页 / ${items} 个书签`)

      return true
    } catch (err) {
      say(err.message || '导出失败')

      return false
    } finally {
      state.busy = false
    }
  }

  /**
   * 覆盖式导入。文件里的页、书签、笔记替代当前的，外观设置不动。
   */
  async function importData(file) {
    if (!file || state.busy) {
      return false
    }

    state.busy = true
    const importScope = { source: runtime.api, epoch: runtime.dataEpoch }
    let payload = null

    try {
      payload = JSON.parse(await file.text())
    } catch (err) {
      say('这个文件不是 JSON')
      state.busy = false

      return false
    }

    if (!payload || !Array.isArray(payload.pages) || !payload.pages.length) {
      say('文件里没有页签')
      state.busy = false

      return false
    }

    state.busy = true

    try {
      if (importScope.source !== runtime.api || importScope.epoch !== runtime.dataEpoch) return false
      const res = await importScope.source.importData(payload)
      if (importScope.source !== runtime.api || importScope.epoch !== runtime.dataEpoch) return false

      runtime.dataEpoch++
      state.failures = state.failures.filter((one) => one.key === 'settings')
      state.failures.forEach((one) => { one.epoch = runtime.dataEpoch })
      state.noteDrafts = {}
      state.noteSaves = {}
      resetNoteJobs()
      state.pages = Array.isArray(res.pages) ? res.pages : []
      state.items = Array.isArray(res.items) ? res.items : []
      state.dock = Array.isArray(res.dock) ? res.dock : []
      state.notesByItem = {}
      state.lastRemoved = null
      state.selecting = false
      state.selected = []
      state.currentPageId = state.pages.length ? state.pages[0].id : 0
      state.marketPageId = state.currentPageId

      const items = (res.imported && res.imported.items) || state.items.length
      say(`已导入 ${state.pages.length} 页 / ${items} 个书签`)

      return true
    } catch (err) {
      say(err.message || '导入失败')
      queueRetry('导入数据', () => importData(file), err, { replay: 'review', key: 'import' })

      return false
    } finally {
      state.busy = false
    }
  }

  return { exportData, importData }
}
