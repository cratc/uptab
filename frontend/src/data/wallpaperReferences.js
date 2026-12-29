export function wallpaperSource(ref) { return String(ref).startsWith('local:')?'local':String(ref).startsWith('account:')?'account':String(ref).startsWith('builtin:')?'builtin':'site' }
export function parseWallpaperRef(ref) { const value=String(ref||''); const match=value.match(/^(local|account|builtin):([\w-]+)$/); return match?{source:match[1],id:match[2]}:{source:'site',url:value} }
export function remapWallpaperSettings(settings, mapping) {
  const ref = (value) => mapping.get(value) || value
  settings.wallpaper = ref(settings.wallpaper || '')
  try { settings.wall_favorites = JSON.stringify(JSON.parse(settings.wall_favorites || '[]').map(ref)) } catch (e) { settings.wall_favorites = '[]' }
  try { settings.wall_categories = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(settings.wall_categories || '{}')).map(([key, value]) => [ref(key), value]))) } catch (e) { settings.wall_categories = '{}' }
  return settings
}
import { runBrowserDb } from './browserDb.js'
// Local images are shared by this browser; protect references from every site's full snapshot.
export async function localSnapshotReferences() {
  const rows = await runBrowserDb('snapshots', 'readonly', (store) => store.getAll())
  return new Set(rows.map((row) => row.data?.full?.settings?.wallpaper).filter((ref) => ref?.startsWith('local:')))
}
