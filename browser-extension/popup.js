document.querySelector('#configure').onclick = () => chrome.runtime.openOptionsPage()
document.querySelector('#collect').onclick = async e => {
  e.target.disabled = true
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const result = await chrome.runtime.sendMessage({ type: 'collect', tabId: tab?.id }).catch(e => ({ error: e.message }))
  document.querySelector('#status').textContent = result.error || '已打开导航页，请在那里确认。'
  if (result.error) e.target.disabled = false
}
