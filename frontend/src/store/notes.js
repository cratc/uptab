/** 笔记加载、窗口、草稿与版本化保存；内部任务表不向其他模块开放。 */
import { computed } from 'vue'
import { todoMetadata } from '../data/todoMetadata.js'
import { draftIdentity, putDraft, removeDraft } from '../data/draftStore.js'
import { ApiError } from '../api.js'
import { failureDetails } from '../api.js'

export function createNotesStore({ runtime, state, itemById, say, clearFailure, queueRetry }) {
  const noteJobs = new Map()
  const diskJobs = new Map()

  const notesVersions = new Map()

  const touchNotes = (itemId) => notesVersions.set(Number(itemId), (notesVersions.get(Number(itemId)) || 0) + 1)

  /* ---------- 笔记 ---------- */

  /**
   * 打开笔记窗口。给了 noteId 就直接定位到那一条。
   */
  function openNoteWindow(item, noteId = 0) {
    const id = Number(item && item.id) || 0

    if (!id) {
      return
    }

    state.noteWindow.itemId = id
    state.noteWindow.mode = 'edit'

    const wanted = Number(noteId) || 0
    const list = state.notesByItem[id]

    state.noteWindow.activeId = wanted || (list && list.length ? list[0].id : 0)

    loadNotes(id)
  }

  function closeNoteWindow() {
    state.noteWindow.itemId = 0
    state.noteWindow.activeId = 0
  }

  function setNoteMode(mode) {
    state.noteWindow.mode = mode === 'preview' ? 'preview' : 'edit'
  }

  function selectNote(id) {
    state.noteWindow.activeId = Number(id) || 0
    state.noteWindow.mode = 'edit'
  }

  const noteWindowItem = computed(() =>
    state.noteWindow.itemId ? itemById(state.noteWindow.itemId) : null
  )

  /** 窗口里那枚磁贴的全部笔记，按排序。 */
  const noteWindowNotes = computed(() => {
    const id = Number(state.noteWindow.itemId)

    return (state.notesByItem[id] || [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  })

  const activeNote = computed(
    () => noteWindowNotes.value.find((one) => Number(one.id) === Number(state.noteWindow.activeId)) || null
  )

  /** 磁贴展开态要用：没拉过就顺手拉一次。 */
  function ensureNotes(itemId) {
    const id = Number(itemId)

    if (!id || state.notesByItem[id]) {
      return
    }

    loadNotes(id)
  }

  async function loadNotes(itemId, force = false) {
    const id = Number(itemId)

    if (!id) {
      return []
    }

    if (!force && state.notesByItem[id]) {
      return state.notesByItem[id]
    }

    state.notesLoading = true
    const version = notesVersions.get(id) || 0
    const epoch = runtime.dataEpoch

    try {
      const res = await runtime.api.notes(id)
      const list = (res && res.notes) || []
      if (epoch !== runtime.dataEpoch || version !== (notesVersions.get(id) || 0)) return state.notesByItem[id] || []
      state.notesByItem[id] = list

      return list
    } catch (err) {
      say(err.message || '笔记没读出来')

      return state.notesByItem[id] || []
    } finally {
      state.notesLoading = false
    }
  }

  async function createNote(itemId, type) {
    const id = Number(itemId)

    if (!id || state.busy) {
      return null
    }

    const kind = type === 'todo' ? 'todo' : 'note'

    state.busy = true

    try {
      const res = await runtime.api.createNote({ item_id: id, type: kind })
      const note = res && res.note

      if (note) {
        touchNotes(id)
        state.notesByItem[id] = (state.notesByItem[id] || []).concat([note])
        state.noteWindow.activeId = note.id
        clearFailure('createNote:' + id + ':' + kind)
      }

      return note
    } catch (err) {
      say(err.message || '没能新建')
      queueRetry('新建笔记', () => createNote(id, type), err, { replay: 'create', key: 'createNote:' + id + ':' + kind })

      return null
    } finally {
      state.busy = false
    }
  }

  /** 草稿留在页面状态中，切换笔记或关闭窗口不会抹掉未保存内容。 */
  function setNoteDraft(noteId, draft) {
    const id = Number(noteId)
    if (!id) return null
    const previous = state.noteDrafts[id]
    const data = { ...todoMetadata(draft), title: String(draft.title || ''), content: String(draft.content || ''), checked: !!draft.checked }
    if (previous && ['title', 'content', 'checked', 'category', 'due_date', 'archived'].every((key) => previous[key] === data[key])) return previous
    const next = { ...data, version: (previous?.version || 0) + 1 }
    state.noteDrafts[id] = next
    state.noteSaves[id] = { status: 'pending', error: '' }
    const identity = draftIdentity(state.user)
    const item = Object.values(state.notesByItem).flat().find((n) => Number(n.id) === id)
    const epoch = runtime.dataEpoch
    const disk = (diskJobs.get(id) || Promise.resolve()).catch(() => {}).then(() => putDraft(identity, `note:${id}`, { ...next, itemId: item?.item_id || state.noteWindow.itemId, noteId: id }, state.revision))
    diskJobs.set(id, disk)
    disk.then(() => { if (epoch === runtime.dataEpoch) state.draftError = '' }, (error) => { if (epoch === runtime.dataEpoch) { state.draftError = '草稿未能保存到本机：' + error.message; say(state.draftError) } })
    return next
  }

  async function saveNote(noteId, draft) {
    const id = Number(noteId)
    if (!id) return false
    const wanted = { ...setNoteDraft(id, draft) }
    let job = noteJobs.get(id)
    if (!job || job.epoch !== runtime.dataEpoch || job.source !== runtime.api) {
      job = { source: runtime.api, epoch: runtime.dataEpoch, pending: null, wanted }
      noteJobs.set(id, job)
    }
    job.wanted = wanted
    if (job.pending) return job.pending
    if (state.authRequired || state.conflict) return false
    const scope = () => job.epoch === runtime.dataEpoch && job.source === runtime.api && noteJobs.get(id) === job
    job.pending = (async () => {
      try {
        await diskJobs.get(id)
        const identity = draftIdentity(state.user)
        let sent
        do {
          sent = job.wanted
          state.noteSaves[id] = { status: 'saving', error: '' }
          const result = await job.source.updateNote(id, { title: sent.title, content: sent.content, checked: sent.checked, ...todoMetadata(sent) })
          if (!scope()) return false
          if (!result?.note) throw new ApiError('笔记保存结果未确认', 0, 'uptab_invalid_response')
          if (state.noteDrafts[id]?.version === sent.version &&
            ['title', 'content', 'checked', 'category', 'due_date', 'archived'].every((key) => state.noteDrafts[id][key] === sent[key])) {
            await diskJobs.get(id)
            await removeDraft(identity, `note:${id}`)
            if (state.noteDrafts[id]?.version === sent.version) delete state.noteDrafts[id]
          }
          patchNote(result.note)
        } while (sent !== job.wanted)
        state.noteSaves[id] = { status: state.noteDrafts[id] ? 'pending' : 'success', error: '' }
        state.failures = state.failures.filter((one) => one.key !== 'note:' + id)
        return true
      } catch (error) {
        if (!scope()) return false
        state.noteSaves[id] = { status: failureDetails(error, runtime.api === runtime.localApi).outcome, error: error.message || '保存失败' }
        say(error.message || '没能保存')
        queueRetry('保存笔记', () => saveNote(id, state.noteDrafts[id] || job.wanted), error, { key: 'note:' + id })
        return false
      } finally { job.pending = null }
    })()
    return job.pending
  }

  /** 勾选保存的是固定目标值；重试不会再次取反。 */
  async function toggleNoteChecked(note) {
    if (!note || state.busy) return false
    const draft = state.noteDrafts[note.id] || note
    const wanted = !draft.checked
    setNoteDraft(note.id, { ...draft, checked: wanted })
    patchNote({ ...note, checked: wanted })
    return saveNote(note.id, { ...draft, checked: wanted })
  }

  async function removeNote(note) {
    if (!note || state.busy) {
      return false
    }

    state.busy = true

    try {
      try { await runtime.api.deleteNote(note.id) } catch (error) {
        if (error.code !== 'uptab_note_missing') throw error
      }

      const id = Number(note.item_id)
      await diskJobs.get(Number(note.id))
      await removeDraft(draftIdentity(state.user), `note:${note.id}`)
      touchNotes(id)
      delete state.noteDrafts[note.id]
      delete state.noteSaves[note.id]
      forgetNoteJob(note.id)
      state.failures = state.failures.filter((one) => one.key !== `note:${note.id}`)
      state.notesByItem[id] = (state.notesByItem[id] || []).filter(
        (one) => Number(one.id) !== Number(note.id)
      )

      if (Number(state.noteWindow.activeId) === Number(note.id)) {
        const list = state.notesByItem[id] || []
        state.noteWindow.activeId = list.length ? list[0].id : 0
      }

      return true
    } catch (err) {
      say(err.message || '没能删除')
      queueRetry('删除笔记', () => removeNote(note), err)

      return false
    } finally {
      state.busy = false
    }
  }

  function patchNote(note) {
    if (!note) {
      return
    }

    const id = Number(note.item_id)
    touchNotes(id)
    const list = state.notesByItem[id]

    if (!list) {
      return
    }

    state.notesByItem[id] = list.map((one) => (Number(one.id) === Number(note.id) ? note : one))
  }

  function resetNoteJobs() {
    noteJobs.clear()
    diskJobs.clear()
  }

  function forgetNoteJob(noteId) {
    noteJobs.delete(Number(noteId))
  }

  return {
    openNoteWindow, closeNoteWindow, setNoteMode, selectNote, noteWindowItem, noteWindowNotes, activeNote,
    ensureNotes, loadNotes, createNote, setNoteDraft, saveNote, toggleNoteChecked, removeNote,
    resetNoteJobs, touchNotes, forgetNoteJob,

  }
}
