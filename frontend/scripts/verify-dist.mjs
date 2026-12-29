/** Verify the complete runtime asset set before copying or packaging a build. */
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../../assets/dist/', import.meta.url))
const primary = JSON.parse(await readFile(path.join(dist, '.vite/manifest.json'), 'utf8'))
const fallback = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'))
assert.deepEqual(fallback, primary, 'The two manifests must match')
assert.equal(primary['src/main.js']?.isEntry, true, 'The WordPress entry must exist')
const assets = new Set()
for (const [key, entry] of Object.entries(primary)) {
  assert.equal(typeof entry.file, 'string', `Missing output file: ${key}`)
  for (const file of [entry.file, ...(entry.css || []), ...(entry.assets || [])]) {
    const target = path.resolve(dist, file)
    const relative = path.relative(dist, target)
    assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative), `Asset escapes dist: ${file}`)
    const info = await stat(target)
    assert.ok(info.isFile() && info.size > 0, `Missing or empty asset: ${file}`)
    assets.add(file)
  }
  for (const imported of [...(entry.imports || []), ...(entry.dynamicImports || [])]) {
    assert.ok(primary[imported], `Missing manifest import: ${imported}`)
  }
}
for (const file of ['dock.css', 'wallpaper.css', 'wallpaper.js']) {
  const shared = await stat(new URL(`../../assets/${file}`, import.meta.url))
  assert.ok(shared.isFile() && shared.size > 0, `Shared runtime asset must exist: ${file}`)
}
console.log(`Build verified: 2 matching manifests, ${assets.size} referenced assets, shared Dock and wallpaper assets`)

const catalog = JSON.parse(await readFile(new URL('../../assets/wallpapers/manifest.json', import.meta.url), 'utf8'))
assert.equal(catalog.schema, 1); assert.equal(catalog.items.length, 12)
const ids = new Set(); let wallpaperBytes = 0
for (const row of catalog.items) {
  assert.ok(!ids.has(row.id)); ids.add(row.id)
  assert.match(row.id, /^uptab-(abstract|nature|city|minimal)-\d{3}$/)
  assert.equal(row.width, 2560); assert.equal(row.height, 1440); assert.equal(row.license, 'CC0-1.0')
  for (const key of ['full', 'thumb']) {
    assert.match(row[key], /^(full|thumbs)\/[a-z0-9-]+\.webp$/)
    const info = await stat(new URL('../../assets/wallpapers/' + row[key], import.meta.url)); assert.ok(info.size > 0); wallpaperBytes += info.size
  }
}
assert.ok(wallpaperBytes < 12*1024*1024)
await stat(new URL('../../assets/wallpapers/LICENSES.md',import.meta.url))
console.log(`Builtin catalog verified: 12 images, 12 thumbnails, ${wallpaperBytes} bytes`)
