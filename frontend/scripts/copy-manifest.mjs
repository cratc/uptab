/**
 * Vite 5 起把 manifest 放进 .vite/ 这个隐藏目录。
 * 有些 FTP / 同步工具默认跳过以点开头的目录，插件就读不到产物了。
 * 这里额外在 assets/dist 根上留一份 manifest.json，PHP 那边两个都会找。
 */

import { copyFile, access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../../assets/dist/', import.meta.url))
const source = dist + '.vite/manifest.json'
const target = dist + 'manifest.json'

try {
  await access(source)
  await copyFile(source, target)
  console.log('manifest.json 已写到 assets/dist/')
} catch (error) {
  console.error('没找到 .vite/manifest.json，先确认 vite build 是否成功')
  process.exitCode = 1
}
