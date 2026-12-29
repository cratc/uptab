import { expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
test('version one wallpaper survives upgrade and aborted snapshot does not succeed', async () => {
  vi.useRealTimers()
  const indexedDB = new IDBFactory()
  vi.stubGlobal('indexedDB', indexedDB)
  const old = await new Promise((resolve) => { const req = indexedDB.open('uptab-nav', 1); req.onupgradeneeded = () => req.result.createObjectStore('wallpapers', { keyPath: 'id' }); req.onsuccess = () => resolve(req.result) })
  await new Promise((resolve) => { const tx = old.transaction('wallpapers', 'readwrite'); tx.objectStore('wallpapers').put({ id: 'old-wallpaper', blob: 'kept' }); tx.oncomplete = resolve })
  old.close()
  const { runBrowserDb, openBrowserDb } = await import('../src/data/browserDb.js')
  expect(await runBrowserDb('wallpapers', 'readonly', (store) => store.getAll())).toEqual([{ id: 'old-wallpaper', blob: 'kept' }])
  await expect(runBrowserDb('snapshots', 'readwrite', (store) => { const req = store.put({ id: 'snapshot' }); store.transaction.abort(); return req })).rejects.toThrow()
  expect(await runBrowserDb('snapshots', 'readonly', (store) => store.getAll())).toEqual([])
  ;(await openBrowserDb()).close()
})
