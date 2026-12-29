import { expect, it, vi } from 'vitest'
import { copy, guestBoard, jsonResponse } from './helpers.js'
import board from './fixtures/board.json'

it('慢响应期间连续修改设置，显示与持久化都保留最后一次输入', async () => {
  const { state, localApi, setSetting } = await guestBoard()
  const original = localApi.saveSettings.bind(localApi)
  let complete
  vi.spyOn(localApi, 'saveSettings').mockImplementationOnce((data) => new Promise((resolve) => {
    complete = async () => resolve(await original(data))
  }))
  setSetting('icon_size', 76)
  await vi.advanceTimersByTimeAsync(400)
  await vi.waitFor(() => expect(complete).toBeTypeOf('function'))
  setSetting('icon_size', 94)
  setSetting('icon_radius', 24)
  await vi.advanceTimersByTimeAsync(400)
  await complete()
  await vi.waitFor(() => expect(state.saving).toBe(false))
  await vi.advanceTimersByTimeAsync(500)
  expect(state.settings).toMatchObject({ icon_size: 94, icon_radius: 24 })
  expect((await localApi.bootstrap()).settings).toMatchObject({ icon_size: 94, icon_radius: 24 })
  expect(state.saving).toBe(false)
  expect(state.saveError).toBe('')
})

it('新笔记内容保存成功后，旧失败任务不能覆盖它', async () => {
  const { state, localApi, loadNotes, saveNote, retryFailures } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  const note = (await loadNotes(item.id))[0]
  vi.spyOn(localApi, 'updateNote').mockRejectedValueOnce(new Error('离线'))
  expect(await saveNote(note.id, { ...note, content: '旧草稿' })).toBe(false)
  expect(await saveNote(note.id, { ...note, content: '最新草稿' })).toBe(true)
  await retryFailures()
  expect((await localApi.notes(item.id)).notes[0].content).toBe('最新草稿')
  expect(state.failures).toHaveLength(0)
})

it('笔记保存失败后仍显示未保存，并在切换笔记后保留草稿', async () => {
  const { state, localApi, loadNotes, openNoteWindow, selectNote } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  const notes = await loadNotes(item.id)
  const { createApp, nextTick } = await import('vue')
  const { default: NoteWindow } = await import('../src/widgets/note/NoteWindow.vue')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(NoteWindow)
  app.mount(root)
  try {
    openNoteWindow(item, notes[0].id)
    await nextTick()
    const editor = document.querySelector('textarea')
    editor.value = '必须保留的未保存正文'
    editor.dispatchEvent(new Event('input', { bubbles: true }))
    vi.spyOn(localApi, 'updateNote').mockRejectedValueOnce(new Error('写入失败'))
    document.querySelector('.pad__foot .primary').click()
    await vi.advanceTimersByTimeAsync(0)
    await nextTick()
    expect(document.querySelector('.pad__hint').textContent).toContain('有改动还没保存')
    selectNote(notes[1].id)
    await nextTick()
    selectNote(notes[0].id)
    await nextTick()
    expect(document.querySelector('textarea').value).toBe('必须保留的未保存正文')
    expect(document.querySelector('.pad__hint').textContent).toContain('有改动还没保存')
  } finally { app.unmount() }
})

it('新建笔记返回 null 不能让失败队列显示全部同步', async () => {
  const { state, localApi, createNote, retryFailures } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  vi.spyOn(localApi, 'createNote').mockRejectedValue(new Error('离线'))
  await createNote(item.id, 'note')
  await retryFailures()
  expect(state.failures).toHaveLength(1)
  expect(state.toast).not.toBe('已全部同步')
})

it('身份失效保留待保存内容，不继续当作网络错误重试', async () => {
  const { state, localApi, setSetting, retryFailures } = await guestBoard()
  const { ApiError } = await import('../src/api.js')
  const save = vi.spyOn(localApi, 'saveSettings').mockRejectedValue(new ApiError('登录已过期', 403, 'rest_cookie_invalid_nonce'))
  setSetting('icon_size', 93)
  await vi.advanceTimersByTimeAsync(400)
  await retryFailures()
  await retryFailures()
  expect(save).toHaveBeenCalledTimes(1)
  expect(state.settings.icon_size).toBe(93)
  expect(state.failures[0]).toMatchObject({ category: 'auth', retryable: false })
})

it('覆盖导入失败后不能通过旧队列覆盖后续编辑', async () => {
  const { state, localApi, importData, retryFailures } = await guestBoard()
  const source = copy(board)
  source.pages[0].title = '旧导入'
  const importer = vi.spyOn(localApi, 'importData').mockRejectedValueOnce(new Error('连接中断'))
  await importData({ text: async () => JSON.stringify(source) })
  await localApi.updatePage(state.pages[0].id, { title: '用户后续修改' })
  await retryFailures()
  expect(importer).toHaveBeenCalledTimes(1)
  expect((await localApi.exportData()).pages[0].title).toBe('用户后续修改')
  expect(state.failures[0].retryable).toBe(false)
})

it('创建结果未知时不重放请求，不把无效成功响应当作保存完成', async () => {
  window.uptabConfig.guest = false
  const { state, addPrivateSite, retryFailures } = await import('../src/store.js')
  state.pages = [{ id: 1, title: '主页', order: 0 }]
  state.currentPageId = 1
  fetch.mockRejectedValueOnce(new TypeError('Response lost'))
  const data = { title: '书签', url: 'https://example.org' }
  expect(await addPrivateSite(data)).toBe(false)
  await retryFailures()
  await retryFailures()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(state.failures[0]).toMatchObject({ outcome: 'unknown', retryable: false })
  const { api } = await import('../src/api.js')
  fetch.mockResolvedValue(jsonResponse(null))
  await expect(api.updateNote(12, { content: '正文' })).rejects.toMatchObject({ outcome: 'unknown' })
})

it('手动补做已明确失败的创建后，旧任务不能再创建一次', async () => {
  const { state, localApi, createNote, retryFailures } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  const before = (await localApi.notes(item.id)).notes.length
  vi.spyOn(localApi, 'createNote').mockRejectedValueOnce(new Error('本地写入暂时失败'))
  await createNote(item.id, 'note')
  await createNote(item.id, 'note')
  await retryFailures()
  expect((await localApi.notes(item.id)).notes).toHaveLength(before + 1)
  expect(state.failures).toHaveLength(0)
})

it('笔记响应到达时保留期间继续输入的草稿，只清除已确认保存的版本', async () => {
  const { state, localApi, loadNotes, saveNote, setNoteDraft } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  const note = (await loadNotes(item.id))[0]
  const original = localApi.updateNote.bind(localApi)
  let finish
  vi.spyOn(localApi, 'updateNote').mockImplementationOnce((id, data) => new Promise((resolve) => {
    finish = async () => resolve(await original(id, data))
  }))
  const saving = saveNote(note.id, { ...note, content: '已提交版本' })
  setNoteDraft(note.id, { ...note, content: '继续输入的新版本' })
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
  await finish()
  expect(await saving).toBe(true)
  expect(state.noteDrafts[note.id].content).toBe('继续输入的新版本')
  expect((await localApi.notes(item.id)).notes[0].content).toBe('已提交版本')
  expect(await saveNote(note.id, state.noteDrafts[note.id])).toBe(true)
  expect(state.noteDrafts[note.id]).toBeUndefined()
  expect((await localApi.notes(item.id)).notes[0].content).toBe('继续输入的新版本')
})

it('文件仍在读取时重复点击导入也只执行一次', async () => {
  const { localApi, importData } = await guestBoard()
  let finish
  const file = { text: () => new Promise((resolve) => { finish = resolve }) }
  const importer = vi.spyOn(localApi, 'importData')
  const first = importData(file)
  expect(await importData(file)).toBe(false)
  finish(JSON.stringify(board))
  expect(await first).toBe(true)
  expect(importer).toHaveBeenCalledTimes(1)
})

it('较早的笔记读取晚到时，不覆盖已经保存的新正文', async () => {
  const { state, localApi, loadNotes, saveNote } = await guestBoard()
  const item = state.items.find((one) => one.title === '项目笔记')
  const old = await localApi.notes(item.id)
  await loadNotes(item.id)
  let finish
  vi.spyOn(localApi, 'notes').mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(old) }))
  const loading = loadNotes(item.id, true)
  expect(await saveNote(old.notes[0].id, { ...old.notes[0], content: '新正文' })).toBe(true)
  finish()
  await loading
  expect(state.notesByItem[item.id][0].content).toBe('新正文')
})
