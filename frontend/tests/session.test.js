import { describe, expect, it, vi } from 'vitest'
import { jsonResponse } from './helpers.js'

describe('会话探测与配置刷新', () => {
  it.each(['expired-html-nonce', ''])('探测不发送 HTML nonce：%s', async (nonce) => {
    window.uptabConfig.nonce = nonce
    fetch.mockResolvedValue(jsonResponse({ user_id: 5, nonce: 'fresh' }))
    const { api } = await import('../src/api.js')
    await api.session()
    const options = fetch.mock.calls[0][1]
    expect(new Headers(options.headers).has('X-WP-Nonce')).toBe(false)
    expect(options.credentials).toBe('same-origin')
    expect(options.cache).toBe('no-store')
  })

  it('会话的漂亮链接 404 后仍可用查询式路由，且两次均不带 nonce', async () => {
    fetch.mockResolvedValueOnce(jsonResponse(null, 404))
      .mockResolvedValueOnce(jsonResponse({ user_id: 5, nonce: 'fresh' }))
    const { api } = await import('../src/api.js')
    expect((await api.session()).user_id).toBe(5)
    const fallback = new URL(fetch.mock.calls[1][0])
    expect(fallback.searchParams.get('rest_route')).toMatch(/^\/uptab\/v1\/session\/\d+$/)
    expect(fetch.mock.calls.every(([, options]) => !new Headers(options.headers).has('X-WP-Nonce'))).toBe(true)
    expect(sessionStorage.getItem('uptab.restMode')).toBe('query')
  })

  it('原生查询式 session URL 保留参数并正确附加时间戳', async () => {
    window.uptabConfig.routes.session = 'http://uptab.test/index.php?rest_route=%2Fuptab%2Fv1%2Fsession&lang=zh'
    fetch.mockResolvedValue(jsonResponse({ user_id: 0 }))
    const { api } = await import('../src/api.js')
    await api.session()
    const url = new URL(fetch.mock.calls[0][0])
    expect(url.searchParams.get('rest_route')).toMatch(/^\/uptab\/v1\/session\/\d+$/)
    expect(url.searchParams.get('lang')).toBe('zh')
  })

  it('游客缓存 HTML 能进入账号数据，并刷新上传与抓取权限', async () => {
    const { api, config } = await import('../src/api.js')
    vi.spyOn(api, 'session').mockResolvedValue({ user_id: 5, guest: false, nonce: 'fresh' })
    vi.spyOn(api, 'bootstrap').mockResolvedValue({ user: { id: 5 }, pages: [{ id: 10 }], items: [{ id: 20 }], settings: {} })
    const upload = vi.spyOn(api, 'importData')
    const { boot, state } = await import('../src/store.js')
    await boot()
    expect(state.user.id).toBe(5)
    expect(state.items).toEqual([{ id: 20 }])
    expect(config.guest).toBe(false)
    expect(config.nonce).toBe('fresh')
    fetch.mockResolvedValue(jsonResponse({ ok: true }))
    await expect(api.libraryFetch('https://example.org')).resolves.toEqual({ ok: true })
    await expect(api.uploadMedia(new File(['image'], 'icon.png'))).resolves.toEqual({ ok: true })
    expect(new Headers(fetch.mock.calls.at(-1)[1].headers).get('X-WP-Nonce')).toBe('fresh')
    expect(upload).not.toHaveBeenCalled()
  })

  it('退出后使用游客数据、清空旧 nonce 和账号撤销缓存', async () => {
    window.uptabConfig.guest = false
    const { api, config } = await import('../src/api.js')
    vi.spyOn(api, 'session').mockResolvedValue({ user_id: 0, guest: true, nonce: 'anonymous-nonce' })
    const { boot, state } = await import('../src/store.js')
    state.user = { id: 5 }
    state.notesByItem = { 20: [{ content: '账号内容' }] }
    state.lastRemoved = { rows: [{ id: 20 }], label: '账号笔记' }
    await boot()
    expect(state.user).toBeNull()
    expect(config.guest).toBe(true)
    expect(config.nonce).toBe('')
    expect(state.notesByItem).toEqual({})
    expect(state.lastRemoved).toBeNull()
    await expect(api.libraryFetch('https://example.org')).rejects.toMatchObject({ code: 'uptab_guest_denied' })
  })

  it('公开接口不被缓存的过期 nonce 阻断', async () => {
    fetch.mockImplementation(async (_url, options) => new Headers(options.headers).has('X-WP-Nonce')
      ? jsonResponse({ code: 'rest_cookie_invalid_nonce' }, 403)
      : jsonResponse({ sites: [] }))
    const { api } = await import('../src/api.js')
    await expect(api.librarySites({ page: 1 })).resolves.toEqual({ sites: [] })
  })
})
