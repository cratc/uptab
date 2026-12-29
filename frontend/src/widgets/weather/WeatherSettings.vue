<script setup>
import { ref } from 'vue'
import { api } from '../../api.js'
const props = defineProps({ draft: Object }); const emit = defineEmits(['change'])
const query = ref(''), cities = ref([]), error = ref(''), loading = ref(false)
async function search() { loading.value = true; error.value = ''; try { const r = await api.widgetData('weather', { query: query.value }); cities.value = r.cities || []; if (!r.ok) error.value = r.message } catch (e) { error.value = e.message } finally { loading.value = false } }
function pick(city) { Object.assign(props.draft, { city: city.name, latitude: city.latitude, longitude: city.longitude }); emit('change') }
</script>
<template><section><label>手动查询城市 <input v-model="query" aria-label="天气城市查询" @keydown.enter.prevent="search"></label><button :disabled="loading" @click="search">查询</button><p>{{ error }}</p><button v-for="city in cities" :key="city.name + city.latitude" @click="pick(city)">{{ city.name }} · {{ city.admin1 }} · {{ city.country }}</button><p>当前：{{ draft.city || '未选择' }}。查询由 Open-Meteo 提供；不请求精确定位。</p></section></template>
