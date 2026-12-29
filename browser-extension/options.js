import { navigationUrl } from './shared.js'
const input = document.querySelector('#navigation'), local = document.querySelector('#local'), status = document.querySelector('#status')
const previous = await chrome.storage.local.get(['navigation', 'local'])
input.value = previous.navigation || ''; local.checked = !!previous.local
document.querySelector('form').addEventListener('submit', async e => {
  e.preventDefault()
  try {
    const navigation = navigationUrl(input.value.trim(), local.checked), origin = new URL(navigation).origin + '/*'
    if (!await chrome.permissions.request({ origins: [origin] })) throw new Error('未授予权限，配置尚未保存')
    const old = await chrome.storage.local.get('navigation')
    await chrome.storage.local.set({ navigation, local: local.checked })
    if (old.navigation && new URL(old.navigation).origin !== new URL(navigation).origin) await chrome.permissions.remove({ origins: [new URL(old.navigation).origin + '/*'] })
    status.textContent = '已保存。打开新标签页，或点击工具栏收藏当前网页。'
  } catch (error) { status.textContent = error.message }
})
