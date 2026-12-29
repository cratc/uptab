import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { sha256 as hash } from '@noble/hashes/sha2.js'
const MAX = 110 * 1024 * 1024
export const sha256 = async (bytes) => Array.from(hash(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('')
export function fromBase64(value) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)) }
export function toBase64(bytes) { let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text) }
export function validateMetadata(data) {
  if (data?.format !== 'uptab-nav' || data.schema !== 2 || !Array.isArray(data.assets) || data.assets.length > 60 || !data.settings || typeof data.settings !== 'object') throw new Error('完整备份格式无效')
  const keys = new Set()
  for (const a of data.assets) {
    if (!/^[\w-]{1,80}$/.test(a.key) || a.path !== `assets/${a.key}` || keys.has(a.key) || a.size > 10 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(a.mime)) throw new Error('资源路径、大小或类型无效')
    keys.add(a.key)
  }
  if (data.settings.wallpaper?.startsWith('asset:') && !keys.has(data.settings.wallpaper.slice(6))) throw new Error('壁纸资源引用无效')
  return data
}
export async function makeBackup(data, blobs = new Map()) {
  data = JSON.parse(JSON.stringify(validateMetadata(data)))
  const files = {}; let total = 0
  for (const a of data.assets) {
    const bytes = a.content ? fromBase64(a.content) : blobs.get(a.key)
    delete a.content; delete a.source_ref
    if (!bytes) { a.included = false; continue }
    if (bytes.length !== a.size || await sha256(bytes) !== a.sha256) throw new Error('图片摘要不一致')
    total += bytes.length; if (total > MAX) throw new Error('备份超过大小上限')
    files[a.path] = bytes; a.included = true
  }
  files['backup.json'] = strToU8(JSON.stringify(data))
  return zipSync(files, { level: 0 })
}
export async function readBackup(bytes) {
  if (bytes.length > MAX) throw new Error('备份超过 110 MiB')
  let total = 0
  const files = unzipSync(bytes, { filter: (file) => {
    if (file.name !== 'backup.json' && !/^assets\/[\w-]{1,80}$/.test(file.name)) throw new Error('备份包含非法路径')
    total += file.originalSize
    if (total > MAX || file.originalSize > (file.name === 'backup.json' ? 5 : 10) * 1024 * 1024) throw new Error('展开大小超过上限')
    return true
  } })
  if (!files['backup.json']) throw new Error('缺少 backup.json')
  const data = validateMetadata(JSON.parse(strFromU8(files['backup.json'])))
  for (const a of data.assets) {
    const content = files[a.path]
    if (a.included && !content) throw new Error('已包含图片缺失')
    if (content) { if (content.length !== a.size || await sha256(content) !== a.sha256) throw new Error('图片摘要不一致'); a.content = toBase64(content) }
  }
  return data
}
