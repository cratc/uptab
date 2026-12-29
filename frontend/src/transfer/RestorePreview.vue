<script setup>
import { state, restoreBackup } from '../store.js'
</script>
<template>
  <div v-if="state.restorePreview" class="restore-preview">
    <h3>完整恢复预览</h3><p>将替换桌面、私有库、笔记、外观和包含的图片；先保存完整恢复点。</p>
    <p>{{ state.restorePreview.data.pages.length }} 页 · {{ state.restorePreview.data.items.length }} 个磁贴 · {{ state.restorePreview.data.notes.length }} 条笔记 · {{ state.restorePreview.data.assets.length }} 张图片</p>
    <p>未包含资源：{{ (state.restorePreview.data.missing || []).join('；') || '无' }}</p>
    <p v-if="state.restorePreview.data.unsaved_drafts?.length">有 {{ state.restorePreview.data.unsaved_drafts.length }} 份草稿另列在 backup.json 中，恢复时不会覆盖已保存笔记。</p>
    <p v-if="state.restorePreview.error">{{ state.restorePreview.error }}。结果未知请先核对回执 {{ state.restorePreview.operationId }} 与当前数据。</p>
    <button :disabled="state.restorePreview.status !== 'ready'" @click="restoreBackup">确认完整恢复</button>
    <button @click="state.restorePreview = null">关闭</button>
  </div>
</template>
<style scoped>.restore-preview{margin:18px 0;padding:14px;border:1px solid var(--ut-line);border-radius:12px;font-size:13px;line-height:1.7}button{padding:8px 12px;margin:8px;background:var(--ut-fill);border-radius:8px}</style>
