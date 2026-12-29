<script setup>
import { state } from '../../store.js'
import WidgetFrame from '../WidgetFrame.vue'
import { lunarText } from '../../data/lunar.js'
const props=defineProps({tile:Object,preview:Boolean,labelHidden:Boolean,selecting:Boolean,selected:Boolean})
const now=new Date()
</script>
<template><WidgetFrame v-bind="props" @open="state.dailyWindow={type:'calendar',id:tile.id}"><div class="daily-tile"><strong>{{ now.getMonth()+1 }}月</strong><b>{{ now.getDate() }}</b><small>{{ lunarText(now) || '农历不可用' }}</small><span v-if="tile.h>=2">{{ now.toLocaleDateString('zh-CN',{weekday:'long'}) }}</span></div></WidgetFrame></template>
