<script setup>
import { computed, watch } from 'vue'
import { state, closeImport, previewImport, commitImport, reconcileImport } from '../store.js'
const wizard = computed(() => state.importWizard)
const locked = computed(() => ['saving', 'unknown', 'done'].includes(wizard.value?.status))
watch(() => wizard.value && [wizard.value.mode, wizard.value.duplicate_policy, wizard.value.mapping, wizard.value.target_page, wizard.value.target_category], () => { if (wizard.value && !locked.value) { wizard.value.preview = null; wizard.value.request = null; wizard.value.status = 'editing' } }, { deep: true })
const scopeText = computed(() => wizard.value?.kind === 'restore' ? (wizard.value.restore_scope || '所选恢复点') : wizard.value?.data?.userlib ? '桌面、Dock、笔记和私有书签库' : '桌面、Dock和笔记')
</script>
<template>
  <div v-if="wizard" class="import-mask" @click.self="!state.busy && closeImport()">
    <section v-dialog-focus="closeImport" class="import-preview" role="dialog" aria-modal="true" aria-label="导入预览" tabindex="-1" @keydown.esc.stop="!state.busy && closeImport()">
      <header><h2>{{ wizard.kind === 'migration' ? '迁移本机游客数据' : wizard.kind === 'restore' ? '核对恢复操作' : '导入预览' }}</h2><button :disabled="state.busy" aria-label="关闭导入预览" @click="closeImport">✕</button></header>
      <p class="hint">范围：{{ scopeText }}。外观设置和图片不在本轮迁移与恢复范围内；本机图片继续留在本机。</p>
      <p v-if="wizard.kind === 'migration'" class="hint">本机原数据继续保留。关闭或取消时不向账号写入数据。</p>
      <div v-if="wizard.kind !== 'restore'" class="choices">
        <label>导入方式<select v-model="wizard.mode" :disabled="locked"><option value="merge">合并，保留现有数据</option><option value="replace">覆盖所选范围，先保存恢复点</option></select></label>
        <label>重复网址<select v-model="wizard.duplicate_policy" :disabled="locked"><option value="skip">跳过同一位置的重复项</option><option value="keep">保留重复项</option></select></label>
        <label v-if="wizard.parsed">桌面目录映射<select v-model="wizard.mapping" :disabled="locked"><option value="folders">完整路径命名单级文件夹</option><option value="pages">完整路径转页签</option></select></label>
        <label v-if="wizard.mode === 'merge'">桌面目标<select v-model.number="wizard.target_page" :disabled="locked"><option :value="0">按目录/页签名称对应</option><option v-for="page in state.pages" :key="page.id" :value="page.id">{{ page.title }}</option></select></label>
      </div>
      <p v-if="wizard.parsed" class="hint">读取 {{ wizard.parsed.items.length }} 条有效书签、{{ wizard.parsed.categories.length }} 个私有分类；忽略 {{ wizard.parsed.ignored }} 条非法链接。完整私有目录保留。</p>
      <div v-if="wizard.parsed" class="mapping-preview"><strong>桌面映射</strong><p v-for="(page, i) in wizard.data.pages" :key="`p${i}`">页签：{{ page.title }}</p><p v-for="(item, i) in wizard.data.items.filter((one) => one.kind === 'folder')" :key="`f${i}`">文件夹：{{ item.title }}</p></div>
      <div v-if="wizard.preview" class="counts" role="status">预览版本 {{ wizard.preview.revision }} · 新增 {{ wizard.preview.counts.pages }} 页 / {{ wizard.preview.counts.items }} 个磁贴 / {{ wizard.preview.counts.userlib }} 条库书签 / {{ wizard.preview.counts.categories }} 个私有分类 / {{ wizard.preview.counts.notes }} 条笔记；跳过 {{ wizard.preview.counts.skipped }} 项。</div>
      <p v-if="wizard.error" role="alert" class="error">{{ wizard.error }}</p>
      <p v-if="wizard.status === 'done'" role="status">已确认保存。恢复点与原本机数据已保留。</p>
      <footer><button v-if="!locked" :disabled="wizard.status === 'previewing'" @click="previewImport">{{ wizard.status === 'previewing' ? '正在预览…' : '生成预览' }}</button><button v-if="wizard.status === 'ready'" class="primary" @click="commitImport">{{ wizard.kind === 'migration' ? '确认迁移到当前账号' : '确认导入' }}</button><button v-if="wizard.status === 'unknown'" @click="reconcileImport">查询操作回执</button><button :disabled="state.busy" @click="closeImport">{{ wizard.kind === 'migration' && wizard.status !== 'done' ? '保留本机并关闭' : '关闭' }}</button></footer>
    </section>
  </div>
</template>
<style scoped>
.import-mask{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:24px;background:var(--ut-scrim);backdrop-filter:blur(8px)}.import-preview{width:min(720px,100%);max-height:90dvh;overflow:auto;padding:24px;border:1px solid var(--ut-line);border-radius:22px;background:var(--ut-panel-solid);box-shadow:var(--ut-shadow-lg);color:var(--ut-ink)}header,footer{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}h2{font-size:19px;margin:0}.hint{color:var(--ut-ink-dim);line-height:1.7;font-size:13px}.choices{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:20px 0}label{display:grid;gap:8px;font-size:13px;min-width:0}select,button{border:1px solid var(--ut-line);border-radius:10px;padding:10px;background:var(--ut-fill);color:var(--ut-ink);min-width:0;max-width:100%}button:disabled{opacity:.5}.primary{background:var(--ut-primary);color:white}.counts,.mapping-preview{padding:14px;background:var(--ut-fill);border-radius:12px;line-height:1.8;font-size:13px;margin-bottom:14px}.mapping-preview{max-height:160px;overflow:auto}.mapping-preview p{margin:4px 0;overflow-wrap:anywhere}.error{color:#ff8989;line-height:1.7}footer{justify-content:flex-end;margin-top:20px}@media(max-width:600px){.import-mask{padding:12px max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom))}.import-preview{padding:18px;max-height:94dvh}.choices{grid-template-columns:1fr}footer button{flex:1;min-height:44px}}
</style>
