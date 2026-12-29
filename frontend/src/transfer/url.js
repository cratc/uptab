// Preserve paths, query parameters and fragments; normalize only scheme/host/default ports.
export function normalizeUrl(raw) {
  if (typeof raw !== 'string' || /[\x00-\x20<>"\x7f]/.test(raw.trim())) return ''
  const m = raw.trim().match(/^(https?):\/\/([^/?#]+)(.*)$/i)
  if (!m || m[2].includes('@')) return ''
  try { if (!new URL(raw).hostname) return '' } catch { return '' }
  const scheme = m[1].toLowerCase()
  const host = m[2].toLowerCase().replace(scheme === 'https' ? /:443$/ : /:80$/, '')
  return `${scheme}://${host}${m[3]}`
}
