import { setImmediate as realImmediate } from 'node:timers'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.stubGlobal('setImmediate', realImmediate)
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  window.uptabConfig = {
    guest: true,
    nonce: 'expired-html-nonce',
    routes: Object.fromEntries([
      ['session', 'session'], ['bootstrap', 'bootstrap'], ['settings', 'settings'],
      ['items', 'items'], ['itemsRestore', 'items/restore'], ['notes', 'notes'],
      ['librarySites', 'library/sites'], ['libraryFetch', 'library/fetch'],
      ['media', 'media'], ['dataImport', 'data/import'],
    ].map(([key, route]) => [key, `http://uptab.test/wp-json/uptab/v1/${route}`])),
  }
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected network request')))
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})
