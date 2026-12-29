import { describe,it,expect } from 'vitest'
import { FIELDS,findSettings,resolveSection,sectionResetKeys } from '../src/settings/definitions.js'
import { GUEST_DEFAULTS } from '../src/data/preset.js'
describe('settings inventory and resets',()=>{
 it('covers every existing default with a searchable label and scope',()=>{expect(FIELDS.map(f=>f.key).sort()).toEqual(Object.keys(GUEST_DEFAULTS).sort());for(const f of FIELDS){expect(f.label).not.toBe(f.key);expect(findSettings(f.key).some(x=>x.key===f.key)).toBe(true)}})
 it('finds concrete fields and import actions, preserving legacy sections',()=>{expect(findSettings('圆角').map(f=>f.key)).toContain('icon_radius');expect(findSettings('壁纸').map(f=>f.key)).toContain('wallpaper');expect(findSettings('导入').map(f=>f.key)).toContain('import');expect(resolveSection('dock')).toBe('dock');expect(resolveSection('wallpapers')).toBe('wallpaper')})
 it('excludes images and user collections from appearance reset',()=>{expect(sectionResetKeys('wallpaper')).not.toContain('wallpaper');expect(sectionResetKeys('wallpaper')).not.toContain('wall_favorites');expect(sectionResetKeys('engine')).not.toContain('search_engines');expect(sectionResetKeys('dock')).toContain('dock_on_global')})
})
