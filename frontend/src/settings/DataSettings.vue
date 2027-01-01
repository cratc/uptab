<script setup>
import { computed, onMounted } from 'vue'
import RestorePreview from '../transfer/RestorePreview.vue'
import { api } from '../api.js'
import { localApi } from '../data/localSource.js'
import { exportBackup, previewBackup } from '../store.js'
import { state, say, askConfirm, exportData, importData, openImport, loadSnapshots, previewSnapshot, restoreSnapshot, recoverPending } from '../store.js'

/**
 * 数据管理。
 *
 * 导出：把页、书签、笔记打成一个 JSON 下载下来。
 * 导入：覆盖式 —— 清掉当前的页、书签、笔记，用文件里的替代；
 *       外观设置（图标、壁纸这些）不在导入范围，保持不动。
 */
const limit = computed(() => Number(state.limits.import) || 500)

const pages = computed(() => state.pages.length)
const items = computed(() => state.items.length + state.dock.length)

async function onFile(event) {
  const file = event.target.files && event.target.files[0]

  // 先清空，选同一个文件也能再触发。
  event.target.value = ''

  if (!file) {
    return
  }

  let info = ''

  try {
    const data = JSON.parse(await file.text())
    info = `${(data.pages || []).length} 页 / ${(data.items || []).length} 个书签 / ${(data.notes || []).length} 条笔记`
  } catch (err) {
    say('这个文件不是 JSON')

    return
  }

  askConfirm({
    title: '导入数据',
    text: '导入会清掉当前的页、书签与笔记，用文件里的替代。',
    detail: `${file.name}（${info}）。外观设置不受影响。`,
    okText: '导入',
    danger: true,
    onOk: () => importData(file),
  })
}
onMounted(() => { loadSnapshots(); recoverPending() })
function restore(id) { askConfirm({ title: '恢复所选范围', text: '先保存当前内容的恢复点，再恢复所选桌面或书签库。外观和图片不受影响。', danger: true, onOk: () => restoreSnapshot(id) }) }
</script>

<template>
  <div class="data">
    <section class="data-card">
      <h3 data-setting-key="backup" tabindex="-1" class="group">备份与导出</h3>
      <p class="tip">完整 ZIP 包含桌面、外观、私有库和可读取的个人图片。外部图标与站点图库不包含在内；未保存的草稿会单独列出。</p>
      <div class="settings-actions"><button class="primary" type="button" :disabled="state.busy" @click="exportBackup">导出完整 ZIP</button><button class="settings-button" type="button" :disabled="state.busy" @click="exportData">仅导出书签 JSON</button></div>
      <p class="hint">当前共 {{ pages }} 个页签、{{ items }} 个书签。JSON 包含书签与笔记，不包含外观设置。</p>
    </section>
    <section class="data-card">
      <h3 data-setting-key="import" tabindex="-1" class="group">导入书签</h3>
      <p class="tip">支持浏览器 HTML 与 uptab JSON。先预览目录、新增内容和重复项，再选择合并或覆盖；覆盖前自动保存恢复点。</p>
      <div class="settings-actions"><label class="upload"><input class="bulk-file" type="file" accept=".html,.htm,.json" :disabled="state.busy" @change="openImport($event.target.files[0]); $event.target.value = ''"><span>选择文件并预览</span></label></div>
      <details class="legacy-import"><summary>从旧版 JSON 直接恢复</summary><p class="tip">将覆盖当前页签、书签与笔记，外观保持不变。文件内最多包含 {{ limit }} 个书签。</p><label class="upload"><input type="file" accept="application/json,.json" :disabled="state.busy" @change="onFile"><span>{{ state.busy ? '处理中…' : '选择 JSON 并恢复' }}</span></label></details>
    </section>
    <section class="data-card">
      <h3 class="group">恢复完整备份</h3>
      <p class="tip">选择之前导出的 ZIP，核对预览后恢复桌面、外观和个人图片。</p>
      <div class="settings-actions"><label class="upload"><input type="file" accept=".zip" :disabled="state.busy" @change="previewBackup($event.target.files[0]); $event.target.value = ''">选择 ZIP 并预览</label></div>
      <RestorePreview />
    </section>
    <section class="data-card">
      <h3 data-setting-key="snapshots" tabindex="-1" class="group">最近恢复点</h3>
      <p class="tip">为当前账号或游客保留最近 5 份记录，包含桌面、底栏、笔记或私有库，不包含外观与图片。</p>
      <div class="settings-actions"><button class="settings-button" type="button" :disabled="state.busy" @click="(state.user?api:localApi).createSnapshot('full').then(loadSnapshots).catch(e=>say(e.message))">保存完整恢复点</button><button type="button" class="settings-button" @click="loadSnapshots">刷新列表</button></div>
      <p v-if="!state.snapshots.length" class="snapshots-empty">暂无恢复点，可先保存一份当前数据。</p>
      <div v-for="snapshot in state.snapshots" :key="snapshot.id" class="snapshot-row"><span>{{ snapshot.created_at }} · {{ snapshot.scope }} · 版本 {{ snapshot.revision }}</span><button class="settings-button" type="button" @click="previewSnapshot(snapshot.id)">预览</button><button class="settings-button" type="button" :disabled="state.busy" @click="restore(snapshot.id)">恢复</button></div>
      <div v-if="state.snapshotPreview" class="snapshot-detail"><strong>恢复范围：{{ state.snapshotPreview.scope }}</strong><p>桌面 {{ state.snapshotPreview.data.desktop?.items?.length || 0 }} 项；私有库 {{ state.snapshotPreview.data.userlib?.items?.length || state.snapshotPreview.data.userlib?.userlib?.length || 0 }} 项</p><button class="settings-button" type="button" @click="state.snapshotPreview = null">关闭预览</button></div>
    </section>
  </div>
</template>
<style scoped>
.data { display:grid; gap:16px; }
.data-card { padding:20px; border:1px solid var(--ut-line); border-radius:16px; background:var(--ut-glass-thin); }
.data-card .group { margin-top:0; }
.data-card .hint { margin-bottom:0; }
.legacy-import { margin-top:18px; padding-top:14px; border-top:1px solid var(--ut-line); font-size:12px; }
.legacy-import summary { color:var(--ut-ink-dim); cursor:pointer; line-height:1.7; }
.snapshots-empty { color:var(--ut-ink-dim); font-size:12px; margin:18px 0 0; }
.snapshot-row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding:14px 0; border-bottom:1px solid var(--ut-line); font-size:12px; overflow-wrap:anywhere; }
.snapshot-row span { flex:1; min-width:140px; }
.snapshot-detail { margin-top:16px; line-height:1.7; padding:14px; background:var(--ut-fill); border-radius:12px; font-size:12px; }
@media(max-width:700px) { .data-card { padding:16px; } }
</style>
