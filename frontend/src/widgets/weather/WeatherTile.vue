<script setup>
import { computed, watch } from 'vue'
import { loadWidgetData, widgetDataOf, openWidgetSettings } from '../../store.js'
import WidgetFrame from '../WidgetFrame.vue'
const props = defineProps({ tile: Object, preview: Boolean, labelHidden: Boolean, selecting: Boolean, selected: Boolean })
const config = computed(() => props.tile.payload?.config || {}), data = computed(() => widgetDataOf(props.tile))
watch(config, () => { if (!props.preview && config.value.city) loadWidgetData('weather', config.value) }, { immediate: true, deep: true })
</script>
<template><WidgetFrame v-bind="props" @open="openWidgetSettings(tile.id)"><div class="daily-tile"><strong>{{ preview ? '北京' : config.city || '选择城市' }}</strong><b>{{ preview ? '20°C' : data?.current ? data.current.temperature_2m + '°C' : '☁' }}</b><span v-if="data?.forecast && tile.w >= 2" v-for="(day, i) in data.forecast.time" :key="day">{{ day.slice(5) }} {{ data.forecast.temperature_2m_min[i] }}–{{ data.forecast.temperature_2m_max[i] }}°</span><small>{{ data?.message || data?.error || (data?.updated ? '更新 ' + new Date(data.updated).toLocaleTimeString() : 'Open-Meteo') }}</small><button v-if="!preview && config.city" @pointerdown.stop @click.stop="loadWidgetData('weather', config, true)">刷新</button></div></WidgetFrame></template>
