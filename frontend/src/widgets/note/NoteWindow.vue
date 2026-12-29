<script setup>
import { computed, reactive, ref, watch } from 'vue'
import {
  activeNote,
  askConfirm,
  closeNoteWindow,
  createNote,
  noteWindowItem,
  noteWindowNotes,
  removeNote,
  saveNote,
  setNoteDraft,
  selectNote,
  setNoteMode,
  state,
} from '../../store.js'
import { renderMarkdown } from './markdown.js'

/**
 * 笔记窗口。60vw × 80vh，一个磁贴一本。
 *
 * 左边是这本笔记的目录（笔记 / 待办两栏），右边是正文，编辑 / 预览两态切换。
 * 正文由 markdown.js 先转义再排版，写什么标签都不会被当标签跑。
 */
const form = reactive({ title: '', content: '', checked: false, category: '', due_date: '', archived: false })
const showArchived = ref(false)
const view = ref('note')
const dirty = computed(() => !!state.noteDrafts[Number(state.noteWindow.activeId)])

const item = computed(() => noteWindowItem.value)
const notes = computed(() => noteWindowNotes.value)

const list = computed(() => notes.value.filter((one) => one.type === view.value && (!!one.archived === showArchived.value)))

const current = computed(() => activeNote.value)

const preview = computed(() => renderMarkdown(form.content))

const title = computed(() => (item.value && item.value.title) || '我的笔记')

const mode = computed(() => state.noteWindow.mode)

watch(
  current,
  (note) => {
    if (!note) {
      form.title = ''
      form.content = ''
      form.checked = false

      return
    }

    const draft = state.noteDrafts[note.id] || note
    form.title = draft.title || ''
    form.content = draft.content || ''
    form.checked = !!draft.checked
    form.category = draft.category || ''; form.due_date = draft.due_date || ''; form.archived = !!draft.archived
    view.value = note.type
  },
  { immediate: true }
)

watch(
  notes,
  (rows) => {
    const wanted = Number(state.noteWindow.activeId)

    if (wanted && rows.some((one) => Number(one.id) === wanted)) {
      return
    }

    // 还没选中，或选中的那条没了：落到第一条；一条都没有就空着。
    selectNote(rows.length ? rows[0].id : 0)
  },
  { immediate: true }
)

function touch() {
  if (current.value) setNoteDraft(current.value.id, { ...form })
}

function pick(note) {
  selectNote(note.id)
}

function switchView(next) {
  if (view.value === next) {
    return
  }

  view.value = next

  // 这一栏有就挑第一条，没有就清空选择（右边显示「还没内容」＋新建入口），
  // 不让「待办」这一栏下面挂着一条笔记。
  const first = notes.value.find((one) => one.type === next)

  selectNote(first ? first.id : 0)
}

function add() {
  createNote(item.value && item.value.id, view.value)
}

function save() {
  if (!current.value) {
    return
  }

  saveNote(current.value.id, { ...form })
}

function remove() {
  if (!current.value) {
    return
  }

  askConfirm({
    title: '删除这一条',
    text: `确定删除「${current.value.title || '未命名'}」？`,
    okText: '删除',
    danger: true,
    onOk: () => removeNote(current.value),
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="item" class="mask" @click.self="closeNoteWindow">
      <div class="pad" v-dialog-focus="closeNoteWindow" role="dialog" aria-modal="true" aria-label="笔记与待办">
        <header class="pad__head">
          <h3 class="pad__title">{{ title }}</h3>
          <button class="pad__close" type="button" title="关闭" @click="closeNoteWindow">✕</button>
        </header>

        <div class="pad__body">
          <aside class="side">
            <div class="side__tabs">
              <button
                type="button"
                :class="{ 'is-on': view === 'note' }"
                @click="switchView('note')"
              >
                笔记
              </button>
              <button
                type="button"
                :class="{ 'is-on': view === 'todo' }"
                @click="switchView('todo')"
              >
                待办
              </button>
            </div>

            <label><input v-model="showArchived" type="checkbox">查看归档</label>
            <div class="side__list ut-scroll">
              <button
                v-for="note in list"
                :key="note.id"
                class="side__item"
                :class="{ 'is-on': Number(note.id) === Number(state.noteWindow.activeId) }"
                type="button"
                @click="pick(note)"
              >
                <span v-if="note.type === 'todo'" class="side__box" aria-hidden="true">
                  {{ note.checked ? '✓' : '' }}
                </span>
                <span class="side__name">{{ note.title || '未命名' }}</span>
              </button>

              <p v-if="!list.length" class="side__empty">
                {{ view === 'todo' ? '还没有待办' : '还没有笔记' }}
              </p>
            </div>

            <button class="side__add" type="button" :disabled="state.busy" @click="add">
              ＋ 新建{{ view === 'todo' ? '待办' : '笔记' }}
            </button>
          </aside>

          <section class="main">
            <div class="main__bar">
              <input
                v-model="form.title"
                class="main__name"
                type="text"
                maxlength="160"
                placeholder="标题"
                @input="touch"
              >

              <label v-if="view === 'todo'" class="main__done">
                <input v-model="form.checked" type="checkbox" @change="touch">
                <span>已完成</span>
              </label>

              <div class="main__segs">
                <button type="button" :class="{ 'is-on': mode === 'edit' }" @click="setNoteMode('edit')">
                  编辑
                </button>
                <button type="button" :class="{ 'is-on': mode === 'preview' }" @click="setNoteMode('preview')">
                  预览
                </button>
              </div>
            </div>

            <div v-if="!current" class="main__blank">
              左边还没有内容，点下面的「＋ 新建」记一条。
            </div>

            <template v-else>
              <div v-if="view==='todo'" class="todo-meta"><label>分类 <input v-model="form.category" maxlength="80" @input="touch"></label><label>截止日期 <input v-model="form.due_date" type="date" @input="touch"></label><label><input v-model="form.archived" type="checkbox" @change="touch">归档</label></div>
              <textarea
                v-if="mode === 'edit'"
                v-model="form.content"
                class="main__editor ut-scroll"
                spellcheck="false"
                placeholder="随便写。支持 # 标题、**粗体**、- 列表、[文字](链接)"
                @input="touch"
              />

              <!-- 正文先转义再排版，所以这里的 v-html 不会把笔记内容当标签执行 -->
              <div v-else class="main__preview ut-scroll" v-html="preview" />
            </template>
          </section>
        </div>

        <footer class="pad__foot">
          <button v-if="current" class="link" type="button" @click="remove">删除这一条</button>

          <span class="pad__hint">
            {{ view === 'todo' ? '待办' : '笔记' }} · 共 {{ list.length }} 条
            <template v-if="dirty"> · 有改动还没保存</template>
          </span>

          <button class="ghost" type="button" @click="closeNoteWindow">关闭</button>
          <button class="primary" type="button" :disabled="state.busy || !current" @click="save">保存</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.todo-meta{display:flex;gap:8px;flex-wrap:wrap;padding:10px;font-size:12px}.todo-meta input{max-width:140px;color:var(--ut-ink);background:var(--ut-fill);padding:5px;border-radius:5px}
  .mask {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 86;
  }

  .pad {
    width: 60vw;
    height: 80vh;
    max-width: 1180px;
    max-height: 900px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--ut-line);
    border-radius: 22px;
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-lg);
  }

  .pad__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--ut-line);
  }

  .pad__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }

  .pad__close {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--ut-ink-dim);
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .pad__close:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .pad__body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 220px 1fr;
  }

  .side {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-right: 1px solid var(--ut-line);
    background: var(--ut-bg-0);
  }

  .side__tabs {
    display: flex;
    gap: 4px;
    padding: 12px 12px 6px;
  }

  .side__tabs button {
    flex: 1;
    padding: 7px 0;
    border-radius: 9px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .side__tabs button.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .side__list {
    flex: 1;
    min-height: 0;
    padding: 6px 10px;
  }

  .side__item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 11px;
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: left;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .side__item:hover {
    background: var(--ut-fill);
    color: var(--ut-ink);
  }

  .side__item.is-on {
    background: rgba(0, 132, 255, 0.16);
    color: var(--ut-ink);
  }

  .side__box {
    flex: 0 0 auto;
    width: 15px;
    height: 15px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ut-line-strong);
    border-radius: 4px;
    font-size: 10px;
    line-height: 1;
  }

  .side__name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .side__empty {
    margin: 16px 4px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    text-align: center;
  }

  .side__add {
    margin: 8px 12px 14px;
    padding: 9px 0;
    border: 1px dashed var(--ut-line);
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .side__add:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .main {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 14px 18px 10px;
  }

  .main__bar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--ut-line);
  }

  .main__name {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: var(--ut-fill-3);
    font-size: 14.5px;
    font-weight: 600;
    outline: none;
  }

  .main__name:focus {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .main__done {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    white-space: nowrap;
    cursor: pointer;
  }

  .main__segs {
    display: inline-flex;
    flex: 0 0 auto;
    padding: 3px;
    border-radius: 999px;
    background: var(--ut-fill);
  }

  .main__segs button {
    padding: 6px 14px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .main__segs button.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .main__blank {
    flex: 1;
    display: grid;
    place-items: center;
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  .main__editor,
  .main__preview {
    flex: 1;
    min-height: 0;
    margin-top: 12px;
    padding: 12px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 14px;
    background: var(--ut-fill-2);
    font-size: 14px;
    line-height: 1.85;
  }

  .main__editor {
    resize: none;
    outline: none;
    font-family: inherit;
  }

  .main__editor:focus {
    border-color: rgba(0, 132, 255, 0.45);
  }

  .main__preview :deep(h2),
  .main__preview :deep(h3),
  .main__preview :deep(h4) {
    margin: 0.6em 0 0.4em;
    font-size: 1.12em;
  }

  .main__preview :deep(p) {
    margin: 0 0 0.7em;
  }

  .main__preview :deep(ul) {
    margin: 0 0 0.7em;
    padding-left: 1.3em;
  }

  .main__preview :deep(code) {
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--ut-fill-press);
    font-size: 0.92em;
  }

  .main__preview :deep(a) {
    color: var(--ut-accent);
  }

  .pad__foot {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 20px 16px;
    border-top: 1px solid var(--ut-line);
  }

  .link {
    color: var(--ut-danger);
    font-size: 12.5px;
  }

  .link:hover {
    text-decoration: underline;
  }

  .pad__hint {
    flex: 1;
    color: var(--ut-ink-dim);
    font-size: 12px;
  }

  .ghost {
    padding: 9px 18px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .ghost:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .primary {
    padding: 9px 22px;
    border-radius: 999px;
    background: var(--ut-primary);
    color: #fff;
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .primary:hover {
    background: var(--ut-accent-press);
  }

  .primary:disabled {
    opacity: 0.55;
    cursor: default;
  }
@media(max-width:768px){.pad{width:calc(100vw - 24px);height:92dvh;max-height:92dvh;border-radius:16px}.pad__head{padding:12px}.pad__close{width:44px;height:44px}.pad__body{grid-template-columns:minmax(0,1fr);grid-template-rows:150px minmax(0,1fr)}.side{border-right:0;border-bottom:1px solid var(--ut-line)}.side__tabs{padding:6px}.side__list{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;flex:1}.side__item{flex-shrink:0;max-width:180px}.side__add{padding:8px;min-height:36px}.main__bar{padding:10px;flex-wrap:wrap;gap:6px}.main__name{min-width:0;width:100%}.main__segs{margin-left:auto}.main__editor{padding:12px;min-height:80px}.pad__foot{padding:10px;gap:8px;flex-wrap:wrap}.pad__hint{font-size:11px}.primary,.ghost{min-height:44px}}
</style>
