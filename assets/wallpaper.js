/** 首屏和 Vue 共用的背景层。模板在 head 内联此文件，构建入口复用同一实例。 */
;(function () {
  if (window.uptabWallpaper) return

  const root = document.documentElement
  let current = null
  let pending = null

  function number(value, fallback, max) {
    const parsed = Number(value)
    return Math.min(max, Math.max(0, Number.isFinite(parsed) ? parsed : fallback))
  }

  function paint(settings, url) {
    const dark = root.dataset.uptabTheme === 'dark'
    const dim = number(settings.wallpaper_dim, 0, 80) / 100
    const rgb = dark && settings.wallpaper_dark_dim ? '0, 0, 0' : '255, 255, 255'
    const bright = number(settings.wallpaper_bright, 100, 100) / 100
    const blur = number(settings.wallpaper_blur, 0, 40)
    root.style.setProperty('--ut-wallpaper-image', `linear-gradient(rgba(${rgb}, ${dim}), rgba(${rgb}, ${dim})), url(${JSON.stringify(url)})`)
    root.style.setProperty('--ut-wallpaper-filter', `brightness(${bright}) blur(${blur}px)`)
    root.dataset.uptabWallpaper = 'custom'
  }

  function release(item) {
    if (item?.ownedUrl) URL.revokeObjectURL(item.ownedUrl)
  }

  function showDefault() {
    root.style.removeProperty('--ut-wallpaper-image')
    root.style.removeProperty('--ut-wallpaper-filter')
    root.dataset.uptabWallpaper = 'default'
    release(current)
    current = null
  }

  /** 只读取当前图片，避免首屏等待整份本地图库。连接不交给图库模块持有。 */
  function readLocal(id) {
    return new Promise((resolve) => {
      let db
      let settled = false
      const finish = (blob) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (db) db.close()
        resolve(blob)
      }
      const timer = setTimeout(() => finish(null), 2500)
      try {
        if (!window.indexedDB || !id) return finish(null)
        // The application owns schema upgrades. The head only reads the installed version.
        const request = window.indexedDB.open('uptab-nav')
        // 丢失的本地图片只降级显示，不在首屏重建数据库。
        request.onupgradeneeded = () => request.transaction.abort()
        request.onerror = request.onblocked = () => finish(null)
        request.onsuccess = () => {
          db = request.result
          if (settled) return db.close()
          try {
            if (!db.objectStoreNames.contains('wallpapers')) return finish(null)
            const tx = db.transaction('wallpapers', 'readonly')
            const read = tx.objectStore('wallpapers').get(id)
            let blob = null
            read.onsuccess = () => { blob = read.result?.blob || null }
            tx.oncomplete = () => finish(blob)
            tx.onerror = tx.onabort = () => finish(null)
          } catch (error) { finish(null) }
        }
      } catch (error) { finish(null) }
    })
  }

  function accountUrl(id) {
    const config = window.uptabWallpaperConfig || {}
    const u = new URL(config.mediaBase || '', location.href)
    if (u.searchParams.has('rest_route')) u.searchParams.set('rest_route', u.searchParams.get('rest_route') + `/${id}/content`)
    else u.pathname += `/${id}/content`
    return u.href
  }
  async function accountBlob(id) {
    const nonce = window.uptabConfig?.nonce || window.uptabWallpaperConfig?.nonce || ''
    const response = await fetch(accountUrl(id), { headers: { 'X-WP-Nonce': nonce }, credentials: 'same-origin', cache: 'no-store' })
    if (!response.ok || !['image/jpeg','image/png','image/webp'].includes(response.headers.get('content-type')?.split(';')[0])) throw new Error('Account wallpaper unavailable')
    return response.blob()
  }
  function decodeImage(url) {
    return new Promise((resolve) => {
      const image = new Image()
      let settled = false
      const finish = (ok) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        image.onload = image.onerror = null
        resolve(ok)
      }
      const timer = setTimeout(() => finish(false), 12000)
      image.fetchPriority = 'high'
      image.decoding = 'async'
      image.onerror = () => finish(false)
      image.onload = () => {
        if (typeof image.decode !== 'function') finish(true)
      }
      image.src = url
      if (typeof image.decode === 'function') {
        image.decode().then(() => finish(true), () => finish(false))
      }
    })
  }

  function apply(settings = {}, resolvedUrl = '') {
    const raw = typeof settings.wallpaper === 'string' ? settings.wallpaper : ''
    if (!raw) {
      pending = null
      showDefault()
      return Promise.resolve(true)
    }
    if (current?.raw === raw) {
      pending = current
      current.settings = { ...settings }
      paint(current.settings, current.url)
      return Promise.resolve(true)
    }
    if (pending?.raw === raw && !pending.failed && (!resolvedUrl || pending.url)) {
      pending.settings = { ...settings }
      return pending.promise
    }

    const job = { raw, settings: { ...settings }, url: '', ownedUrl: '', failed: false, promise: null }
    pending = job
    if (!current && root.dataset.uptabWallpaper !== 'default') root.dataset.uptabWallpaper = 'pending'
    job.promise = (async () => {
      try {
        if (raw.startsWith('builtin:')) {
          job.url = window.uptabWallpaperConfig?.builtin?.[raw] || ''
          if (!job.url) throw new Error('Builtin wallpaper is unavailable')
        } else if (raw.startsWith('account:') && !resolvedUrl) {
          const blob = await accountBlob(raw.slice(8)); if (pending !== job) return false; job.ownedUrl = URL.createObjectURL(blob); job.url = job.ownedUrl
        } else if (raw.startsWith('local:') && !resolvedUrl) {
          const blob = await readLocal(raw.slice(6))
          if (pending !== job) return false
          if (!blob) throw new Error('Local wallpaper is unavailable')
          job.ownedUrl = URL.createObjectURL(blob)
          job.url = job.ownedUrl
        } else {
          job.url = new URL(resolvedUrl || raw, window.location.href).href
        }
        const decoded = await decodeImage(job.url)
        if (pending !== job) {
          release(job)
          return false
        }
        if (!decoded) throw new Error('Wallpaper could not be decoded')
        const previous = current
        paint(job.settings, job.url)
        current = job
        release(previous)
        return true
      } catch (error) {
        release(job)
        job.ownedUrl = ''
        job.failed = true
        if (pending === job && !current) showDefault()
        return false
      }
    })()
    return job.promise
  }

  const controller = { apply, accountBlob, refreshTheme: () => { if (current) paint(current.settings, current.url) }, ready: Promise.resolve(false) }
  window.uptabWallpaper = controller
  const config = window.uptabWallpaperConfig
  if (config) {
    let settings = config.settings || {}
    if (config.guest) {
      try {
        const saved = JSON.parse(window.localStorage.getItem('uptab.guest.data') || 'null')
        if (saved?.schema === 1 && saved.settings && typeof saved.settings === 'object') settings = { ...settings, ...saved.settings }
      } catch (error) { /* 本地存储不可读时不影响应用启动。 */ }
    }
    controller.ready = apply(settings)
  }
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) release(current)
  })
})()
