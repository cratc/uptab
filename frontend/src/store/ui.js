/** 链接、菜单和通用确认框。 */
import { reactive } from 'vue'

export function createUiStore({ state }) {
  /* ---------- 打开链接 ---------- */

  /**
   * 打开一个网址。默认新标签页；「始终新页面打开」关掉时在本页跳转。
   *
   * 墙面上的书签有好几处（网格、文件夹封面、文件夹面板、底栏、热榜），
   * 全走这一个口子 —— 否则开关只对其中一处生效，看着像坏了。
   * 判定用 === false 而不是 falsy：设置还没回来时按默认（新标签）走，不闪。
   */
  function openLink(url) {
    if (!url) {
      return
    }

    if (state.settings.open_new_tab === false) {
      window.location.href = url

      return
    }

    window.open(url, '_blank', 'noopener')
  }

  /* ---------- 右键菜单 ---------- */

  function openMenu(type, id, x, y) {
    state.menu = { open: true, x: Number(x) || 0, y: Number(y) || 0, type, id: Number(id) || 0 }
  }

  function closeMenu() {
    state.menu.open = false
  }

  /* ---------- 通用确认框 ---------- */

  const confirmBox = reactive({
    open: false,
    title: '',
    text: '',
    detail: '',
    okText: '确认',
    danger: false,
    onOk: null,
  })

  function askConfirm(options) {
    Object.assign(confirmBox, {
      open: true,
      title: '',
      text: '',
      detail: '',
      okText: '确认',
      danger: false,
      onOk: null,
    }, options || {})
  }

  async function runConfirm() {
    const job = confirmBox.onOk

    confirmBox.open = false

    if (typeof job === 'function') {
      await job()
    }
  }

  function closeConfirm() {
    confirmBox.open = false
  }

  return { openLink, openMenu, closeMenu, confirmBox, askConfirm, runConfirm, closeConfirm }
}
