import { it,expect } from 'vitest'
import {guestBoard} from './helpers.js'
it('todo category, local civil deadline and archive survive export, re-import, delete and undo',async()=>{
  const s=await guestBoard(),item=s.state.items.find(i=>i.title==='项目笔记'),note=(await s.loadNotes(item.id))[0]
  await s.localApi.updateNote(note.id,{type:'todo',category:'工作',due_date:'2026-10-30',archived:true,checked:true})
  const backup=await s.localApi.exportData();expect(backup.notes[0]).toMatchObject({category:'工作',due_date:'2026-10-30',archived:true})
  await s.localApi.importData(backup)
  const data=await s.localApi.bootstrap(),owner=data.items.find(i=>i.title==='项目笔记'),snapshot=await s.localApi.itemSnapshot(owner.id)
  await s.localApi.deleteItem(owner.id);const restored=await s.localApi.restoreItems(snapshot)
  expect((await s.localApi.notes(restored.restored[owner.id])).notes[0]).toMatchObject({category:'工作',due_date:'2026-10-30',archived:true})
})
