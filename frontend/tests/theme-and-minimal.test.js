import {it,expect,vi} from 'vitest'
it('theme follows system changes and minimal only hides presentation without changing layout',async()=>{
  let changed, dark=false
  const refreshTheme=vi.fn();window.uptabWallpaper={refreshTheme}
  vi.stubGlobal('matchMedia',()=>({get matches(){return dark},addEventListener:(_,fn)=>{changed=fn}}))
  delete window.uptabTheme;await import('../../assets/theme.js')
  window.uptabTheme.apply({theme:'system',minimal:true});expect(document.documentElement.dataset.uptabTheme).toBe('light');expect(document.documentElement.dataset.uptabMinimal).toBe('true')
  dark=true;changed();expect(document.documentElement.dataset.uptabTheme).toBe('dark')
  expect(refreshTheme).toHaveBeenCalledTimes(2)
  window.uptabTheme.apply({theme:'light',minimal:false});expect(document.documentElement.dataset.uptabMinimal).toBe('false')
})
