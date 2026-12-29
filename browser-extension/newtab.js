document.querySelector('#configure').onclick = () => chrome.runtime.openOptionsPage()
const result = await chrome.runtime.sendMessage({ type: 'config' }).catch(e => ({ error: e.message }))
if (result.navigation) location.replace(result.navigation)
else document.querySelector('#status').textContent = result.error || '先设置自己的 uptab 导航地址。'
