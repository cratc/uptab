<script setup>
import { state, recoverDraft, adoptServer, clearReview, reconcileReview, downloadCurrent } from '../store.js'
</script>
<template>
  <aside v-if="state.conflict || state.recoveredDrafts.length || state.pendingReviews.length || state.draftError" class="recovery" aria-live="polite">
    <strong>保存与恢复</strong>
    <p v-if="state.draftError">{{ state.draftError }}</p>
    <template v-if="state.conflict">
      <p>{{ state.conflict.message }}</p>
      <button @click="adoptServer">保留草稿并采用服务器版</button>
      <button @click="downloadCurrent">另存当前方案</button>
    </template>
    <div v-for="row in state.recoveredDrafts" :key="row.id">
      <p>未保存草稿：{{ row.content.title || row.entity }} · {{ new Date(row.updatedAt).toLocaleString() }}</p>
      <button v-if="row.entity !== 'desktop'" @click="recoverDraft(row)">恢复编辑</button>
      <button v-if="row.entity.startsWith('note:')" @click="recoverDraft(row, 'copy')">保留两份</button>
      <button @click="downloadCurrent(row)">下载此草稿</button>
      <button @click="recoverDraft(row, 'discard')">丢弃</button>
    </div>
    <div v-for="row in state.pendingReviews" :key="row.id">
      <p>待核对：{{ row.label }}。{{ row.message }}（请核对数据后再创建）</p>
      <button v-if="row.operationId" @click="reconcileReview(row)">核对操作回执</button>
      <button @click="clearReview(row)">已核对，移除此记录</button>
    </div>
  </aside>
</template>
<style scoped>
.recovery{position:fixed;right:18px;bottom:100px;z-index:42;max-width:min(430px,calc(100vw - 36px));max-height:65vh;overflow:auto;background:var(--ut-glass-strong);color:var(--ut-ink);border:1px solid var(--ut-glass-line);padding:18px;border-radius:18px;box-shadow:var(--ut-shadow-glass)}
p{margin:10px 0;font-size:13px}button{padding:7px 10px;margin:3px;background:var(--ut-fill);border-radius:8px}
</style>
