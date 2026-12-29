import { it,expect,vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { guestBoard } from './helpers.js'
it('resolves stable builtin IDs, random picks and keeps the old image after failure',async()=>{
 const s=await guestBoard(),ref='builtin:uptab-nature-001'
 window.uptabWallpaperConfig={builtin:{[ref]:'https://example.org/nature.webp'}}
 s.state.wallpapers=[{ref,url:'https://example.org/nature.webp'}]
 expect(s.resolveWallpaperUrl(ref)).toBe('https://example.org/nature.webp');expect(s.resolveWallpaperUrl('builtin:missing')).toBe('')
 expect(s.pickRandomWallpaper()).toBe(ref)
 s.state.settings.wallpaper='https://example.org/old.webp';window.uptabWallpaper={apply:vi.fn().mockResolvedValue(false)}
 await s.shuffleWallpaper();expect(s.state.settings.wallpaper).toBe('https://example.org/old.webp')
 delete window.uptabWallpaperConfig;delete window.uptabWallpaper
})
it('ships all categories and unique stable ids',()=>{const data=JSON.parse(readFileSync(resolve(process.cwd(),'../assets/wallpapers/manifest.json'),'utf8'));expect(data.items).toHaveLength(12);expect(new Set(data.items.map(w=>w.id)).size).toBe(12);expect(new Set(data.items.map(w=>w.category)).size).toBe(4)})
