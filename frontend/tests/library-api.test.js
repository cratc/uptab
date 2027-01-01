import { expect, test, vi } from 'vitest'
import { jsonResponse } from './helpers.js'

function abortableFetch() {
  fetch.mockImplementation((_url, { signal }) => new Promise((_resolve, reject) => {
    if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'))
    else signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
  }))
}

test('仓库读取支持取消，取消不会伪装成连接错误', async () => {
  abortableFetch()
  const { api } = await import('../src/api.js')
  const controller = new AbortController()
  const read = api.librarySites({ term: 3, search: 'example.com', page: 2 }, { signal: controller.signal })
  const result = expect(read).rejects.toMatchObject({ name: 'AbortError' })
  controller.abort()
  await result
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
  expect(new Headers(fetch.mock.calls[0][1].headers).has('X-WP-Nonce')).toBe(false)
})

test('仓库超时有可重试提示且请求实际取消', async () => {
  abortableFetch()
  const { api } = await import('../src/api.js')
  const read = api.librarySite(123)
  const result = expect(read).rejects.toMatchObject({ code: 'uptab_library_timeout', retryable: true })
  await vi.advanceTimersByTimeAsync(12000)
  await result
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
})

test('查询式REST的单站点读取保留原参数，刷新绕过浏览器缓存', async () => {
  window.uptabConfig.routes.librarySites = 'http://uptab.test/index.php?rest_route=%2Fuptab%2Fv1%2Flibrary%2Fsites&lang=zh'
  fetch.mockResolvedValue(jsonResponse({ site: { site_id: 123 } }))
  const { api } = await import('../src/api.js')
  await api.librarySite(123, { force: true })
  const url = new URL(fetch.mock.calls[0][0])
  expect(url.searchParams.get('rest_route')).toBe('/uptab/v1/library/sites/123')
  expect(url.searchParams.get('lang')).toBe('zh')
  expect(fetch.mock.calls[0][1].cache).toBe('no-store')
  expect(vi.getTimerCount()).toBe(0)
})

test('响应体读取中取消仍保持AbortError', async () => {
  fetch.mockImplementation(async (_url, { signal }) => ({
    ok: true, status: 200,
    json: () => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })),
  }))
  const { api } = await import('../src/api.js')
  const controller = new AbortController()
  const read = api.librarySites({}, { signal: controller.signal })
  const result = expect(read).rejects.toMatchObject({ name: 'AbortError' })
  await Promise.resolve()
  controller.abort()
  await result
})
