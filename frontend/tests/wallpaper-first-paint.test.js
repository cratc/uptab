import { afterEach, beforeEach, expect, test, vi } from 'vitest'

let images
const root = () => document.documentElement
const background = () => root().style.getPropertyValue('--ut-wallpaper-image')

beforeEach(() => {
  images = []
  delete window.uptabWallpaper
  delete window.uptabWallpaperConfig
  root().removeAttribute('data-uptab-wallpaper')
  root().style.removeProperty('--ut-wallpaper-image')
  root().style.removeProperty('--ut-wallpaper-filter')
  const NativeURL = window.URL
  vi.stubGlobal('URL', class extends NativeURL {
    static createObjectURL = vi.fn(() => 'blob:early-wallpaper')
    static revokeObjectURL = vi.fn()
  })
  vi.stubGlobal('Image', class {
    constructor() {
      this.loaded = new Promise((resolve, reject) => {
        this.finish = resolve
        this.fail = () => reject(new Error('Image failed'))
      })
      images.push(this)
    }
    decode() { return this.loaded }
  })
})

afterEach(() => {
  delete window.uptabWallpaper
  delete window.uptabWallpaperConfig
  root().removeAttribute('data-uptab-wallpaper')
  root().style.removeProperty('--ut-wallpaper-image')
  root().style.removeProperty('--ut-wallpaper-filter')
})

async function start(config) {
  window.uptabWallpaperConfig = config
  await import('../../assets/wallpaper.js')
  await vi.advanceTimersByTimeAsync(0)
  return window.uptabWallpaper
}

test('the head starts the saved wallpaper before the application and keeps it across mounting', async () => {
  const settings = { wallpaper: 'https://example.com/server.jpg', wallpaper_dim: 20, wallpaper_bright: 75, wallpaper_blur: 8 }
  const controller = await start({ guest: false, settings })
  expect(images[0].src).toBe(settings.wallpaper)
  expect(root().dataset.uptabWallpaper).toBe('pending')
  images[0].finish()
  await controller.ready
  expect(root().dataset.uptabWallpaper).toBe('custom')
  expect(background()).toContain('server.jpg')
  expect(root().style.getPropertyValue('--ut-wallpaper-filter')).toBe('brightness(0.75) blur(8px)')
  const initial = background()
  document.body.innerHTML = '<div class="uptab-wallpaper"><div class="uptab-wallpaper__image"></div></div><div id="uptab-app">正在载入…</div>'
  document.getElementById('uptab-app').innerHTML = '<div class="wall">桌面</div>'
  await controller.apply(settings)
  expect(background()).toBe(initial)
  expect(images).toHaveLength(1)
  expect(document.querySelector('.uptab-wallpaper')).not.toBeNull()
})

test('guests restore the wallpaper from the existing local data without waiting for bootstrap', async () => {
  localStorage.setItem('uptab.guest.data', JSON.stringify({ schema: 1, settings: { wallpaper: 'https://example.com/guest.jpg' } }))
  const controller = await start({ guest: true, settings: {} })
  expect(images[0].src).toContain('guest.jpg')
  images[0].finish()
  await controller.ready
  expect(background()).toContain('guest.jpg')
})

test('guest settings never replace the signed-in user wallpaper', async () => {
  localStorage.setItem('uptab.guest.data', JSON.stringify({ schema: 1, settings: { wallpaper: 'https://example.com/guest.jpg' } }))
  const controller = await start({ guest: false, settings: { wallpaper: 'https://example.com/account.jpg' } })
  images[0].finish()
  await controller.ready
  expect(background()).toContain('account.jpg')
  expect(background()).not.toContain('guest.jpg')
})

test('the default gradient is selected immediately only when no wallpaper is configured', async () => {
  const controller = await start({ guest: false, settings: { wallpaper: '' } })
  await controller.ready
  expect(root().dataset.uptabWallpaper).toBe('default')
  expect(images).toEqual([])
})

test('unavailable guest storage does not prevent the application from initializing', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage disabled') })
  const controller = await start({ guest: true, settings: {} })
  await controller.ready
  expect(root().dataset.uptabWallpaper).toBe('default')
  expect(await controller.apply({ wallpaper: '' })).toBe(true)
})

test('local startup reads only the selected IndexedDB image and releases its object URL on clear', async () => {
  const get = vi.fn()
  const close = vi.fn()
  vi.stubGlobal('indexedDB', {
    open: vi.fn(() => {
      const tx = { objectStore: () => ({ get }) }
      const read = { result: { blob: new Blob(['image'], { type: 'image/png' }) } }
      get.mockImplementation(() => {
        queueMicrotask(() => { read.onsuccess?.(); tx.oncomplete?.() })
        return read
      })
      const request = { result: { objectStoreNames: { contains: () => true }, transaction: () => tx, close } }
      queueMicrotask(() => request.onsuccess?.())
      return request
    }),
  })
  const controller = await start({ guest: false, settings: { wallpaper: 'local:chosen' } })
  expect(indexedDB.open).toHaveBeenCalledExactlyOnceWith('uptab-nav')
  expect(get).toHaveBeenCalledExactlyOnceWith('chosen')
  expect(images[0].src).toBe('blob:early-wallpaper')
  images[0].finish()
  await controller.ready
  expect(background()).toContain('blob:early-wallpaper')
  expect(close).toHaveBeenCalledOnce()
  await controller.apply({ wallpaper: '' })
  expect(root().dataset.uptabWallpaper).toBe('default')
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:early-wallpaper')
})

test('an earlier image finishing after a newer selection cannot replace the newer wallpaper', async () => {
  const controller = await start({ guest: false, settings: { wallpaper: 'https://example.com/old.jpg' } })
  const old = controller.ready
  const next = controller.apply({ wallpaper: 'https://example.com/new.jpg' })
  await vi.advanceTimersByTimeAsync(0)
  images[1].finish()
  await next
  images[0].finish()
  await old
  expect(background()).toContain('new.jpg')
  expect(background()).not.toContain('old.jpg')
})

test('clearing the wallpaper cancels a pending image and keeps the default background', async () => {
  const controller = await start({ guest: false, settings: { wallpaper: 'https://example.com/pending.jpg' } })
  const pending = controller.ready
  await controller.apply({ wallpaper: '' })
  images[0].finish()
  await pending
  expect(root().dataset.uptabWallpaper).toBe('default')
  expect(background()).toBe('')
})

test('a failed first image falls back without showing the default while it is still loading', async () => {
  const controller = await start({ guest: false, settings: { wallpaper: 'https://example.com/broken.jpg' } })
  expect(root().dataset.uptabWallpaper).toBe('pending')
  images[0].fail()
  expect(await controller.ready).toBe(false)
  expect(root().dataset.uptabWallpaper).toBe('default')
})

test('changing filters or loading a replacement preserves the currently displayed wallpaper', async () => {
  const controller = await start({ guest: false, settings: { wallpaper: 'https://example.com/current.jpg' } })
  images[0].finish()
  await controller.ready
  const original = background()
  await controller.apply({ wallpaper: 'https://example.com/current.jpg', wallpaper_dim: 50, wallpaper_blur: 100 })
  expect(background()).toContain('0.5')
  expect(root().style.getPropertyValue('--ut-wallpaper-filter')).toBe('brightness(1) blur(40px)')
  expect(images).toHaveLength(1)
  const next = controller.apply({ wallpaper: 'https://example.com/broken.jpg' })
  await vi.advanceTimersByTimeAsync(0)
  expect(background()).toContain('current.jpg')
  images[1].fail()
  expect(await next).toBe(false)
  expect(root().dataset.uptabWallpaper).toBe('custom')
  expect(background()).toContain('current.jpg')
  expect(original).toContain('current.jpg')
})
