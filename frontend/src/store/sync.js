/** 失败分类、重试边界与轻提示；重试中的任务只属于当前实例。 */
import { onScopeDispose } from 'vue'
import { failureDetails } from '../api.js'
import { draftIdentity } from '../data/draftStore.js'
import { putPending, removePending } from '../data/pendingStore.js'

export function createSyncStore({ runtime, state }) {
  onScopeDispose(() => clearTimeout(toastTimer), true)
  let toastTimer = 0

  let retryEntry = null

  /* ---------- 未能同步 ---------- */

  /**
   * 写操作失败时把「怎么重来」记下来。
   *
   * 按错误类型与操作语义决定能否重试；覆盖导入和结果未知的创建需要用户先核对。
   * 重试失败会更新原记录，成功确认后才移除；草稿保存使用当前最新版本。
   */
  function clearFailure(key) {
    state.failures = state.failures.filter((one) => one.key !== key)
    removePending(draftIdentity(state.user), key).catch((e) => { state.draftError = e.message })
  }

  function queueRetry(label, run, error, options = {}) {
    const details = failureDetails(error, runtime.api === runtime.localApi)
    if (details.category === 'auth') state.authRequired = true
    const retryable = details.retryable && options.replay !== 'review' &&
      !(options.replay === 'create' && details.outcome === 'unknown')
    const data = { label, run, ...details, retryable, key: options.key,
      outcome: options.outcome || details.outcome,
      message: error?.message || '操作未完成', epoch: runtime.dataEpoch,
      source: runtime.api === runtime.localApi ? 'guest' : 'remote', userId: Number(state.user?.id || 0),
    }
    const previous = state.failures.find((one) => one.run === run || (options.key && one.key === options.key)) ||
      (retryEntry && (!options.key || retryEntry.key === options.key) ? retryEntry : null)
    if (previous) Object.assign(previous, data)
    else state.failures.push({ id: `${Date.now()}-${Math.random()}`, ...data })
    if (data.outcome === 'unknown' || !retryable) putPending(draftIdentity(state.user), { ...data, key: options.key || label, operationId: error?.details?.operation_id }).catch((e) => { state.draftError = '待核对记录未保存：' + e.message })
  }

  /** 点「重试」：按顺序把队里的操作再发一遍，还失败的就留着。 */
  async function retryFailures() {
    if (!state.failures.length || state.busy || state.saving || state.retrying) {
      return
    }

    const batch = state.failures.slice()
    state.retrying = true
    try {
      for (const one of batch) {
        // 前一个任务可能已经确认并移除了此任务，避免它作用于后续新内容。
        if (!state.failures.some((entry) => entry.id === one.id) || !one.retryable || state.authRequired) continue
        if (one.epoch !== runtime.dataEpoch || one.source !== (runtime.api === runtime.localApi ? 'guest' : 'remote') || one.userId !== Number(state.user?.id || 0)) {
          one.retryable = false
          one.message = '数据或账号已变化，请核对后重新操作'
          continue
        }
        let ok = false
        retryEntry = one
        try {
          ok = !!(await one.run())
        } catch (err) {
          ok = false
          Object.assign(one, failureDetails(err, runtime.api === runtime.localApi), { message: err.message || '操作未完成' })
        }
        retryEntry = null
        if (ok) state.failures = state.failures.filter((entry) => entry.id !== one.id)
      }
    } finally {
      retryEntry = null
      state.retrying = false
    }
    say(state.failures.length ? `还有 ${state.failures.length} 项没能同步` :
      Object.keys(state.noteDrafts).length || state.settingsStatus !== 'success' ? '重试已完成，仍有改动未保存' : '已全部同步')
  }

  function dismissFailures() {
    if (state.retrying) return
    state.failures = []
  }

  /* ---------- 轻提示 ---------- */
  function say(message) {
    state.toast = String(message || '')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      state.toast = ''
    }, 2600)
  }

  return { retryFailures, dismissFailures, say, queueRetry, clearFailure }
}
