<script setup>
import { ref,watch } from 'vue'
import { state, openMarket, openSettings, openImport, previewImport, commitImport, say } from '../store.js'
import { presets,presetData } from './presets.js'
const open=ref(false),step=ref(0)
watch(()=>state.helpOpen,v=>{open.value=!!v;if(v)step.value=0})
function done(){state.helpOpen=false;open.value=false}
function action(fn){done();fn()}
async function usePreset(p){try{const data=presetData(p);await openImport({name:'preset.json',size:1,text:async()=>JSON.stringify(data)});await previewImport();await commitImport();if(state.importWizard?.status==='done'){state.importWizard=null;done()}}catch(e){say(e.message)}}
</script>
<template><div v-if="open" class="help-mask" @click.self="done"><section v-dialog-focus="done" role="dialog" aria-label="开始使用 uptab" aria-modal="true"><h2>{{ step===0?'欢迎使用 uptab':'日常使用帮助' }}</h2><template v-if="step===0"><p>无需注册即可开始。本机内容只保存在此浏览器；登录后可主动迁移。</p><p>选择一个初始桌面，或直接添加自己的内容。</p><button v-for="p in presets" :key="p.id" @click="usePreset(p)">{{ p.label }}</button><button @click="step=1">下一步</button></template><template v-else><p>桌面右键或触屏「更多」可编辑、移动；搜索范围切到「我的书签」即可查找收藏。</p><p>快捷键：/ 或 Ctrl+K 搜索，方向键选结果，Enter 打开，Escape 关闭，Ctrl+Z 撤销删除。</p><button @click="step=0">返回</button><button @click="action(()=>openMarket('custom'))">添加书签</button><button @click="action(()=>openSettings('data'))">导入与备份</button><button @click="action(()=>openSettings('account'))">账号与迁移</button></template><button @click="done">跳过 / 关闭</button></section></div></template>
<style scoped>.help-mask{position:fixed;inset:0;z-index:98;background:var(--ut-scrim);display:grid;place-items:center;padding:20px}.help-mask section{width:min(560px,100%);max-height:85dvh;overflow:auto;background:var(--ut-panel-solid);color:var(--ut-ink);padding:25px;border-radius:22px}p{line-height:1.8;margin:16px 0;font-size:14px}button{padding:10px 14px;margin:5px;background:var(--ut-fill);color:var(--ut-ink);border-radius:10px}</style>
