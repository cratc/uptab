<script setup>
import { onMounted, ref } from 'vue'
import { state, openGuestMigration } from '../store.js'
import { exportGuestData } from '../data/localSource.js'
const local = ref(null)
onMounted(async () => { try { local.value = await exportGuestData() } catch {} })
</script>
<template>
  <div v-if="state.user && local" class="guest-migration">
    <h3>本机游客数据</h3><p>检测到 {{ local.pages.length }} 个页签、{{ local.items.length }} 个磁贴和 {{ local.userlib.items.length }} 条私有库书签。可以保留本机、合并到当前账号，或在预览中选择替换账号。</p>
    <p>迁移前后都保留本机原数据。本机图片本轮不会上传；外观设置保持当前账号原样。</p>
    <button type="button" :disabled="state.busy" @click="openGuestMigration">查看迁移预览</button>
  </div>
</template>
<style scoped>.guest-migration{margin-top:24px;padding:18px;border:1px solid var(--ut-line);border-radius:14px}.guest-migration h3{margin:0;font-size:14px}.guest-migration p{font-size:13px;line-height:1.8;color:var(--ut-ink-dim)}button{padding:10px 16px;background:var(--ut-primary);color:white;border-radius:10px}</style>
