import { expect, it } from 'vitest'
import { guestBoard } from './helpers.js'

it('编辑弹窗先于会话探测挂载时，上传与获取按钮仍跟随新身份', async () => {
  const { state, openEditor } = await guestBoard()
  const { createApp, nextTick } = await import('vue')
  const { default: ItemEditor } = await import('../src/editor/ItemEditor.vue')
  const { setSession } = await import('../src/api.js')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(ItemEditor)
  app.mount(root)
  try {
    openEditor(state.items.find((item) => item.title === '阅读').id)
    await nextTick()
    const buttons = () => [...document.querySelectorAll('button')]
    expect(buttons().find((button) => button.textContent.includes('登录后可获取')).disabled).toBe(true)
    setSession({ user_id: 5, nonce: 'fresh' })
    await nextTick()
    const fetchButton = buttons().find((button) => button.textContent.trim() === '获取信息')
    expect(fetchButton).toBeDefined()
    expect(fetchButton.disabled).toBe(false)
    buttons().find((button) => button.textContent.trim() === '本地上传').click()
    await nextTick()
    expect(document.querySelector('input[type="file"]').disabled).toBe(false)
    setSession({ user_id: 0 })
    await nextTick()
    expect(document.querySelector('input[type="file"]').disabled).toBe(true)
  } finally {
    app.unmount()
  }
})
