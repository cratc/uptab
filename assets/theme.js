;(function(){
  if(window.uptabTheme)return
  const root=document.documentElement, media=window.matchMedia?.('(prefers-color-scheme: dark)')
  let settings={}
  const apply=(s)=>{settings=s||{};const dark=settings.theme==='dark'||settings.theme==='system'&&media?.matches;root.dataset.uptabTheme=dark?'dark':'light';root.dataset.uptabMinimal=settings.minimal?'true':'false';root.style.colorScheme=dark?'dark':'light';window.uptabWallpaper?.refreshTheme?.()}
  media?.addEventListener?.('change',()=>apply(settings))
  window.uptabTheme={apply}
  const config=window.uptabWallpaperConfig
  if(config){let s=config.settings||{};if(config.guest){try{s={...s,...JSON.parse(localStorage.getItem('uptab.guest.data')||'{}').settings}}catch(e){}}apply(s)}
})()
