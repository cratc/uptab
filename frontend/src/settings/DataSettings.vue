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
    <h3 data-setting-key="backup" tabindex="-1" class="group">完整备份 / 恢复（ZIP）</h3>
    <p class="tip">包含外观、私有库分类和可读取的个人图片。草稿单独列出；外部图标和站点图库不抓取。恢复使用实体总配额。</p>
    <button class="primary" @click="exportBackup">导出完整 ZIP</button>
    <label class="upload"><input type="file" accept=".zip" @change="previewBackup($event.target.files[0]); $event.target.value = ''">选择 ZIP 并预览</label>
    <RestorePreview />
    <h3 class="group">导出</h3>

    <p class="tip">
      把当前的 {{ pages }} 个页签、{{ items }} 个书签，连同笔记一起打成一个 JSON 文件下载下来。
      外观设置不在里面。
    </p>

    <button class="primary" type="button" :disabled="state.busy" @click="exportData">导出为 JSON</button>

    <h3 class="group is-far">导入</h3>

    <p class="tip">
      选一个之前导出的 JSON，覆盖当前的页、书签与笔记。文件里的书签最多 {{ limit }} 个，
      超了会被拒，不会写进去半个。导入后外观设置保持原样。
    </p>

    <label class="upload">
      <input type="file" accept="application/json,.json" :disabled="state.busy" @change="onFile">
      <span>{{ state.busy ? '处理中…' : '选择文件并导入' }}</span>
    </label>
    <h3 data-setting-key="import" tabindex="-1" class="group is-far">HTML / JSON 合并导入</h3>
    <p class="tip">导入浏览器 HTML 或 uptab JSON，先预览目录映射、实际新增和重复项。可选择合并或覆盖，覆盖前保存恢复点。</p>
    <label class="upload"><input class="bulk-file" type="file" accept=".html,.htm,.json" :disabled="state.busy" @change="openImport($event.target.files[0]); $event.target.value = ''"><span>选择文件并预览</span></label>
    <h3 data-setting-key="snapshots" tabindex="-1" class="group is-far">最近恢复点</h3>
    <p class="tip">每个身份保留最近 5 份；范围仅为桌面、Dock、笔记或私有库，不包含外观设置与图片。</p>
    <button type="button" class="primary" @click="loadSnapshots">刷新恢复点</button><button class="primary" @click="(state.user?api:localApi).createSnapshot('full').then(loadSnapshots).catch(e=>say(e.message))">保存完整恢复点</button>
    <div v-for="snapshot in state.snapshots" :key="snapshot.id" class="snapshot-row"><span>{{ snapshot.created_at }} · {{ snapshot.scope }} · 版本 {{ snapshot.revision }}</span><button type="button" @click="previewSnapshot(snapshot.id)">预览</button><button type="button" :disabled="state.busy" @click="restore(snapshot.id)">恢复</button></div>
    <div v-if="state.snapshotPreview" class="snapshot-detail"><strong>恢复范围：{{ state.snapshotPreview.scope }}</strong><p>桌面 {{ state.snapshotPreview.data.desktop?.items?.length || 0 }} 项；私有库 {{ state.snapshotPreview.data.userlib?.items?.length || state.snapshotPreview.data.userlib?.userlib?.length || 0 }} 项</p><button type="button" @click="state.snapshotPreview = null">关闭预览</button></div>
  </div>
</template>

<style scoped>
  .data {
    padding: 4px 2px 24px;
  }

  .group {
    margin: 8px 0 10px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.16em;
  }

  .group.is-far {
    margin-top: 30px;
    padding-top: 20px;
    border-top: 1px solid var(--ut-line);
  }

  .tip {
    margin: 0 0 14px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.7;
  }

  .primary {
    padding: 9px 22px;
    border-radius: 999px;
    background: var(--ut-primary);
    color: #fff;
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .primary:hover:not(:disabled) {
    background: var(--ut-accent-press);
  }

  .primary:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .upload {
    display: inline-flex;
    align-items: center;
    padding: 9px 20px;
    border: 1px dashed var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    cursor: pointer;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .upload:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .upload input {
    display: none;
  }
.snapshot-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--ut-line);font-size:12px;overflow-wrap:anywhere}.snapshot-row span{flex:1;min-width:160px}.snapshot-row button,.snapshot-detail button{padding:9px 12px;background:var(--ut-fill);border-radius:9px;color:var(--ut-ink)}.snapshot-detail{margin-top:16px;line-height:1.7;padding:14px;background:var(--ut-fill);border-radius:12px}
</style>
