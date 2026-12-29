/** 外观设置、版本化保存与设置面板；定时器和待处理请求封装在实例中。 */
import { onScopeDispose } from 'vue'
import { ApiError } from '../api.js'
import { failureDetails } from '../api.js'
import { putDraft, removeDraft, draftIdentity } from '../data/draftStore.js'
import { FIELDS, resolveSection } from '../settings/definitions.js'

export function createSettingsStore({ runtime, state, queueRetry }) {
  onScopeDispose(() => clearTimeout(saveTimer), true)
  // 拖一次滑块会连发很多次 input，合并到这个间隔之后再发一次请求。
  const SAVE_DELAY = 400

  let saveTimer = 0

  let settingsVersion = 0

  let settingsPending = null
  let diskPending = Promise.resolve()

  /* ---------- 写：外观设置 ---------- */

  function setSetting(key, value) {
    state.settings[key] = value
    queueSave()
  }

  function resetSettingKeys(keys) {
    for (const key of keys) if (FIELDS.some(f => f.key === key && f.resettable) && key in state.defaults) state.settings[key] = state.defaults[key]
    queueSave()
  }

  function resetIconSettings() {
    const keys = [
      'radius_smooth', 'icon_radius', 'icon_size', 'icon_opacity',
      'gap_link', 'gap_row', 'gap_col', 'auto_wrap', 'layout_mode',
      'label_size', 'label_hidden', 'spread_width', 'spread_unit', 'search_gap',
    ]
    keys.forEach((key) => {
      if (key in state.defaults) {
        state.settings[key] = state.defaults[key]
      }
    })
    queueSave()
  }

  /** 搜索框设置页的「重置以上设置」，只回滚这一页管的键。 */
  function resetSearchSettings() {
    const keys = [
      'search_radius', 'search_height', 'search_width', 'search_opacity',
      'search_blur', 'search_text', 'search_visible', 'search_dark_follow',
    ]
    keys.forEach((key) => {
      if (key in state.defaults) {
        state.settings[key] = state.defaults[key]
      }
    })
    queueSave()
  }

  /** 时间设置页的「重置以上设置」。 */
  function resetClockSettings() {
    const keys = [
      'clock_time', 'clock_lunar', 'clock_week', 'clock_date', 'clock_24h',
      'clock_second', 'clock_font', 'clock_size', 'clock_color',
    ]
    keys.forEach((key) => {
      if (key in state.defaults) {
        state.settings[key] = state.defaults[key]
      }
    })
    queueSave()
  }

  /**
   * 壁纸设置页的「重置以上设置」。
   * 故意不含 wallpaper 本身 —— 重置外观不该把当前这张壁纸也清掉。
   */
  function resetWallpaperSettings() {
    const keys = [
      'wallpaper_bright', 'wallpaper_blur', 'wallpaper_dim', 'wallpaper_dark_dim',
      'wall_auto_switch', 'wall_oneclick', 'wall_hold_visible',
    ]
    keys.forEach((key) => {
      if (key in state.defaults) {
        state.settings[key] = state.defaults[key]
      }
    })
    queueSave()
  }

  /**
   * 底栏设置页的「重置以上设置」。
   * 含两个显示开关：重置成默认（书签页显示、全站不显示）。
   */
  function resetDockSettings() {
    const keys = [
      'dock_on_page', 'dock_home', 'dock_on_global', 'dock_reserve', 'dock_exclude', 'dock_hide_below',
      'dock_size', 'dock_gap', 'dock_padding', 'dock_radius', 'dock_icon_radius',
      'dock_opacity', 'dock_blur', 'dock_tint', 'dock_glass', 'dock_pos', 'dock_bottom',
    ]
    keys.forEach((key) => {
      if (key in state.defaults) {
        state.settings[key] = state.defaults[key]
      }
    })
    queueSave()
  }

  function queueSave() {
    settingsVersion++
    state.settingsStatus = 'pending'
    const content = { ...state.settings }, identity = draftIdentity(state.user), revision = state.revision
    diskPending = diskPending.catch(() => {}).then(() => putDraft(identity, 'settings', content, revision))
    diskPending.catch((e) => { state.draftError = '设置草稿未能保存到本机：' + e.message })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(flush, SAVE_DELAY)
  }

  function flush() {
    clearTimeout(saveTimer)
    if (settingsPending) return settingsPending.promise
    if (state.authRequired || state.conflict) return Promise.resolve(false)
    const operation = { source: runtime.api, epoch: runtime.sessionEpoch, promise: null }
    state.saving = true
    state.settingsStatus = 'saving'
    settingsPending = operation
    operation.promise = (async () => {
      try {
        let sentVersion
        do {
          await diskPending
          sentVersion = settingsVersion
          const sent = { ...state.settings }
          const res = await operation.source.saveSettings(sent)
          if (operation.epoch !== runtime.sessionEpoch || operation.source !== runtime.api) return false
          if (!res?.settings) throw new ApiError('保存结果未确认', 0, 'uptab_invalid_response')
          // 服务端的规范化值只应用到期间未被再次编辑的键。
          for (const [key, value] of Object.entries(res.settings)) {
            if (Object.is(state.settings[key], sent[key])) state.settings[key] = value
          }
        } while (sentVersion !== settingsVersion)
        state.saveError = ''
        await removeDraft(draftIdentity(state.user), 'settings')
        if (sentVersion !== settingsVersion) {
          await diskPending
          await putDraft(draftIdentity(state.user), 'settings', { ...state.settings }, state.revision)
          return flushAfterPending()
        }
        state.settingsStatus = 'success'
        state.failures = state.failures.filter((one) => one.key !== 'settings' && one.run !== flush)
        return true
      } catch (err) {
        if (operation.epoch !== runtime.sessionEpoch || operation.source !== runtime.api) return false
        state.saveError = err.message || '保存失败'
        state.settingsStatus = failureDetails(err, runtime.api === runtime.localApi).outcome
        queueRetry('保存外观设置', flush, err, { key: 'settings' })
        return false
      } finally {
        if (settingsPending === operation) {
          state.saving = false
          settingsPending = null
        }
      }
    })()
    return operation.promise
  }

  function flushAfterPending() { saveTimer = setTimeout(flush, SAVE_DELAY); return false }

  function openSettings(section) {
    if (section) {
      state.settingsSection = resolveSection(section)
    }
    state.settingsOpen = true
  }

  function closeSettings() {
    state.settingsOpen = false
  }

  function resetSettingsSession() {
    clearTimeout(saveTimer)
    settingsVersion = 0
    settingsPending = null
  }

  return {
    setSetting, resetSettingKeys, resetIconSettings, resetSearchSettings, resetClockSettings, resetWallpaperSettings,
    resetDockSettings, openSettings, closeSettings, resetSettingsSession,

  }
}
