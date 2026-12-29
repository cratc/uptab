/** getRandomValues is also available on HTTP development sites. */
export function operationId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return crypto.randomUUID()
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return 'uptab-' + Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')
}
