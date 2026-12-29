import { browserKey, openBrowserDb } from './browserDb.js'
export const remaining = (timer, now=Date.now()) => Math.max(0, timer.running ? Math.ceil((timer.deadline-now)/1000) : timer.remaining || 0)
// Read-modify-write in ONE IDB transaction makes completion ownership unique across tabs.
export async function updateTimer(identity, entity, change) {
  const db=await openBrowserDb(), id=browserKey(identity,`pomodoro:${entity}`)
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('timers','readwrite'), s=tx.objectStore('timers'), req=s.get(id); let value
    req.onsuccess=()=>{ try { value=change(req.result || {id,running:false,remaining:1500,mode:'focus',records:[]}); if(value) s.put({...value,id}) } catch(e){tx.abort();reject(e)} }
    tx.oncomplete=()=>resolve(value); tx.onabort=tx.onerror=()=>reject(tx.error || new Error('计时状态未保存'))
  })
}
