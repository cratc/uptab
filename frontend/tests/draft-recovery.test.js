import { it, expect, vi } from 'vitest'
import { guestBoard } from './helpers.js'
it('conflict adoption retains a reactive desktop and note draft before reloading server data', async () => {
  const s = await guestBoard(), { listDrafts } = await import('../src/data/draftStore.js')
  const item = s.state.items.find((i) => i.title === '项目笔记'), note = (await s.loadNotes(item.id))[0]
  s.setNoteDraft(note.id, { ...note, content: 'preserve before adoption' })
  s.state.conflict = { message: 'other client changed' }
  await s.adoptServer()
  const drafts = await listDrafts('guest')
  expect(drafts.find((d) => d.entity === 'desktop').content.pages).toHaveLength(2)
  expect(drafts.find((d) => d.entity.startsWith('note:')).content.content).toBe('preserve before adoption')
  expect(s.state.conflict).toBeNull()
})
it('draft contents survive a new read, are identity isolated, and are removed only after confirmed save', async () => {
  const s = await guestBoard()
  const item = s.state.items.find((i) => i.title === '项目笔记')
  const note = (await s.loadNotes(item.id))[0]
  s.setNoteDraft(note.id, { ...note, content: 'refresh me' })
  const { listDrafts } = await import('../src/data/draftStore.js')
  await vi.waitFor(async () => expect(await listDrafts('guest')).toHaveLength(1))
  expect((await listDrafts('guest'))[0].content.content).toBe('refresh me')
  expect(await listDrafts('user:123')).toHaveLength(0)
  expect(await s.saveNote(note.id, s.state.noteDrafts[note.id])).toBe(true)
  expect(await listDrafts('guest')).toHaveLength(0)
})
it('storage failure prevents reporting the draft as saved', async () => {
  const s = await guestBoard()
  const item = s.state.items.find((i) => i.title === '项目笔记')
  const note = (await s.loadNotes(item.id))[0]
  const db = await import('../src/data/browserDb.js')
  vi.spyOn(db, 'runBrowserDb').mockRejectedValue(new Error('quota'))
  expect(await s.saveNote(note.id, { ...note, content: 'retain' })).toBe(false)
  expect(s.state.noteDrafts[note.id].content).toBe('retain')
  expect(s.state.draftError).toContain('quota')
})
