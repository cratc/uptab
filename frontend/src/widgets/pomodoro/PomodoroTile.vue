<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { state, ensureNotes, saveWidgetConfig } from '../../store.js'
import { draftIdentity } from '../../data/draftStore.js'
import { updateTimer, remaining } from '../../data/pomodoroStore.js'
import { dateKey } from '../calendar/calendar.js'
import WidgetFrame from '../WidgetFrame.vue'
const props=defineProps({tile:Object,preview:Boolean,labelHidden:Boolean,selecting:Boolean,selected:Boolean,windowMode:Boolean})
const timer=ref({remaining:1500,mode:'focus',records:[]}), now=ref(Date.now()), error=ref(''), task=ref(''), busy=ref(false)
const seconds=computed(()=>remaining(timer.value,now.value)), text=computed(()=>`${String(Math.floor(seconds.value/60)).padStart(2,'0')}:${String(seconds.value%60).padStart(2,'0')}`)
const config=computed(()=>props.tile.payload?.config || {}), tasks=computed(()=>Object.values(state.notesByItem).flat().filter(n=>n.type==='todo'&&!n.archived&&!n.checked))
const duration=(mode)=>Math.max(1,Math.min(180,Number(config.value[mode]) || (mode==='focus'?25:mode==='short'?5:15)))*60
let tick=0, audio=null, notified=0
const owner=Array.from(crypto.getRandomValues(new Uint8Array(8))).join('-')
async function enableSound(){try{audio=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();saveWidgetConfig(props.tile,{...config.value,sound:1})}catch(e){error.value='声音不可用'}}
async function enableNotifications(){if(!window.Notification){error.value='此浏览器不支持通知';return}const p=await Notification.requestPermission();if(p==='granted')saveWidgetConfig(props.tile,{...config.value,notify:1})}
function notify(t){const last=t.records[t.records.length-1];if(t.noticeOwner!==owner||!last||last.completedAt===notified)return;notified=last.completedAt;if(config.value.sound&&audio){const o=audio.createOscillator(),g=audio.createGain();g.gain.value=.08;o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.35)}if(config.value.notify&&window.Notification?.permission==='granted')new Notification('番茄钟结束',{body:'可以休息一下了'})}
async function change(fn) { if(props.preview||busy.value)return; busy.value=true; try{timer.value=await updateTimer(draftIdentity(state.user),props.tile.id,fn);error.value=''}catch(e){error.value=e.message}finally{busy.value=false} }
async function sync() {
  now.value=Date.now(); if(props.preview)return
  await change(t=>{ if(!t.initialized) t={...t,initialized:true,remaining:duration('focus')}; if(t.running&&remaining(t,now.value)===0){t={...t,running:false,remaining:0,noticeOwner:owner,records:[...t.records,{day:dateKey(new Date()),mode:t.mode,task:t.task,completedAt:Date.now()}]}; return t} return t });notify(timer.value)
}
function start(){change(t=>({...t,running:true,task:task.value,deadline:Date.now()+(remaining(t)||duration(t.mode))*1000}))}
function pause(){change(t=>({...t,running:false,remaining:remaining(t)}))}
function reset(mode){change(t=>({...t,mode,running:false,remaining:duration(mode),task:task.value}))}
onMounted(()=>{if(!props.preview){sync();tick=setInterval(sync,1000);for(const i of state.items)if(i.payload?.widget_type==='note')ensureNotes(i.id)}})
onBeforeUnmount(()=>{clearInterval(tick);audio?.close()})
</script>
<template><component :is="windowMode?'div':WidgetFrame" v-bind="props" @open="state.dailyWindow={type:'pomodoro',id:tile.id}"><div class="daily-tile" @pointerdown.stop><strong>番茄钟 · {{ timer.mode==='focus'?'专注':timer.mode==='short'?'短休':'长休' }}</strong><b>{{ text }}</b><div><button :disabled="busy" @click.stop="timer.running?pause():start()">{{ timer.running?'暂停':'开始' }}</button><button :disabled="busy" @click.stop="reset(timer.mode)">重置</button></div><template v-if="windowMode"><button @click="enableSound">启用声音</button><button @click="enableNotifications">主动开启通知</button><button @click="reset('focus')">专注</button><button @click="reset('short')">短休</button><button @click="reset('long')">长休</button><label>关联待办<select v-model="task"><option value="">无</option><option v-for="n in tasks" :key="n.id" :value="n.title">{{ n.title }}</option></select></label><p>今日专注 {{ timer.records.filter(r=>r.day===dateKey(new Date())&&r.mode==='focus').length }} 次。计时仅属于本机，默认不响铃。</p></template><small v-if="error">{{ error }}</small></div></component></template>
