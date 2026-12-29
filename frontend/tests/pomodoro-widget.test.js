import { it, expect } from 'vitest'
it('timer is deadline based, persists pauses and coordinates atomic completion across clients', async () => {
  const {remaining,updateTimer} = await import('../src/data/pomodoroStore.js')
  expect(remaining({running:true,deadline:61000},1000)).toBe(60)
  expect(remaining({running:false,remaining:39},90000)).toBe(39)
  await updateTimer('guest',1,t=>({...t,running:true,deadline:0}))
  let notifications=0
  await Promise.all([1,2].map(()=>updateTimer('guest',1,t=>{if(t.running){notifications++;return {...t,running:false,remaining:0}}return t})))
  expect(notifications).toBe(1)
  expect((await updateTimer('guest',1,t=>t)).remaining).toBe(0)
})
