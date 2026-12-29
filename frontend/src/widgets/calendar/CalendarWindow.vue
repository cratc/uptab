<script setup>
import { computed, ref, watchEffect } from 'vue'
import { state, ensureNotes, openNoteWindow } from '../../store.js'
import { monthCells, dateKey, holidayStatus } from './calendar.js'
defineProps({ tile: Object })
const now = new Date(), month = ref(new Date(now.getFullYear(),now.getMonth(),1,12)), chosen = ref(dateKey(now))
const cells = computed(() => monthCells(month.value.getFullYear(),month.value.getMonth()))
watchEffect(() => { for (const i of state.items) if (i.payload?.widget_type === 'note') ensureNotes(i.id) })
const tasks = computed(() => Object.values(state.notesByItem).flat().filter((n) => n.type === 'todo' && !n.archived && n.due_date === chosen.value))
function move(by) { month.value = new Date(month.value.getFullYear(),month.value.getMonth()+by,1,12) }
function open(n) { state.dailyWindow = null; openNoteWindow(state.items.find((i) => i.id === n.item_id), n.id) }
</script>
<template><div class="daily-mask" @click.self="state.dailyWindow=null"><section class="daily-window" v-dialog-focus="() => state.dailyWindow=null" role="dialog" aria-label="日历" aria-modal="true"><header><button @click="move(-1)">上个月</button><strong>{{ month.getFullYear() }}年{{ month.getMonth()+1 }}月</strong><button @click="move(1)">下个月</button><button @click="month = new Date(now.getFullYear(),now.getMonth(),1,12); chosen=dateKey(now)">今天</button><button @click="state.dailyWindow=null">关闭</button></header><p>{{ holidayStatus(month.getFullYear()) }}</p><div class="calendar-days"><span v-for="w in ['一','二','三','四','五','六','日']" :key="w">{{ w }}</span><button v-for="d in cells" :key="d.key" :class="{'is-other':!d.current,'is-chosen':d.key===chosen}" @click="chosen=d.key">{{ d.day }}<small>{{ d.holiday || (d.workday ? '调休上班' : d.lunar) }}</small></button></div><h4>{{ chosen }} 的待办</h4><button v-for="n in tasks" :key="n.id" @click="open(n)">{{ n.checked?'✓':'○' }} {{ n.title }}</button><p v-if="!tasks.length">当天暂无安排</p></section></div></template>
