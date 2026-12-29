<script setup>
import { state } from '../../store.js'
import PomodoroTile from './PomodoroTile.vue'
defineProps({tile:Object})
</script>
<template><div class="daily-mask" @click.self="state.dailyWindow=null"><section class="daily-window" v-dialog-focus="()=>state.dailyWindow=null" role="dialog" aria-label="番茄钟" aria-modal="true"><button @click="state.dailyWindow=null">关闭</button><PomodoroTile :tile="tile" window-mode/></section></div></template>
