;(() => {
  if (window.__uptabCollectBridge) return
  window.__uptabCollectBridge = true
  const id = new URL(location.href).searchParams.get('uptab_collect')
  if (!/^[a-f0-9]{32}$/.test(id || '')) return
  window.addEventListener('message', async event => {
    const m = event.data
    if (event.source !== window || event.origin !== location.origin || m?.channel !== 'uptab-collect-v1' || m.id !== id) return
    if (m.type === 'ready') {
      const result = await chrome.runtime.sendMessage({ type: 'claim', id }).catch(e => ({ error: e.message }))
      window.postMessage({ channel: 'uptab-collect-v1', type: 'intent', id, ...result }, location.origin)
    } else if (m.type === 'result' && ['confirmed', 'unknown', 'cancelled'].includes(m.status)) {
      await chrome.runtime.sendMessage({ type: 'result', id, status: m.status }).catch(() => {})
    }
  })
  window.postMessage({ channel: 'uptab-collect-v1', type: 'bridge', id }, location.origin)
})()
