<script setup>
import { computed, reactive, ref } from 'vue'
import { state, setSetting, say } from '../store.js'
import { allEngines, customEngines, disabledBuiltinIds, plainCustom } from '../data/engines.js'

/**
 * 搜索引擎设置。内置三个 + 用户自己加的，一视同仁地列出、开关。
 *
 * 「当前生效的是哪个」不在这里设 —— 由搜索框右下角那个按钮切换（settings.search_engine）。
 * 这里只管「哪些可用」：全关掉的话搜索框会提示没引擎可用。
 */
const s = state.settings

const list = computed(() => allEngines(s))
const enabledCount = computed(() => list.value.filter((one) => one.enabled).length)

const dialogOpen = ref(false)
const draft = reactive({ id: '', name: '', url: '' })

const isEdit = computed(() => !!draft.id)

function toggle(engine) {
  if (engine.custom) {
    const next = customEngines(s).map((one) =>
      one.id === engine.id ? { ...plainCustom(one), enabled: !engine.enabled } : plainCustom(one)
    )

    setSetting('search_engines', JSON.stringify(next))

    return
  }

  const off = disabledBuiltinIds(s)

  if (off.has(engine.id)) {
    off.delete(engine.id)
  } else {
    off.add(engine.id)
  }

  setSetting('search_disabled', JSON.stringify([...off]))
}

function openAdd() {
  draft.id = ''
  draft.name = ''
  draft.url = ''
  dialogOpen.value = true
}

function openEdit(engine) {
  draft.id = engine.id
  draft.name = engine.name
  draft.url = engine.url
  dialogOpen.value = true
}

function remove(engine) {
  const next = customEngines(s)
    .filter((one) => one.id !== engine.id)
    .map(plainCustom)

  setSetting('search_engines', JSON.stringify(next))
  say(`已删除「${engine.name}」`)
}

function submit() {
  const name = draft.name.trim()
  const url = draft.url.trim()

  if (!name) {
    say('请填名称')

    return
  }

  if (!url) {
    say('请填搜索地址')

    return
  }

  const all = customEngines(s)

  if (isEdit.value) {
    const next = all.map((one) => (one.id === draft.id ? { ...plainCustom(one), name, url } : plainCustom(one)))

    setSetting('search_engines', JSON.stringify(next))
    say('设置已应用，正在保存')
  } else {
    const id = `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

    all.push({ id, name, url, color: '', enabled: true, custom: true })
    setSetting('search_engines', JSON.stringify(all.map(plainCustom)))
    say('已添加')
  }

  dialogOpen.value = false
}
</script>

<template>
  <div class="engine-settings">
    <div class="field" data-setting-key="search_engine"><label class="field__label">当前搜索引擎</label><select aria-label="当前搜索引擎" :value="s.search_engine" @change="setSetting('search_engine',$event.target.value)"><option v-for="engine in list.filter(e=>e.enabled)" :key="engine.id" :value="engine.id">{{ engine.name }}</option></select></div>
    <div class="bar">
      <span class="bar__tip">点右侧开关启用或停用</span>
      <span class="bar__count">已启用 {{ enabledCount }} 个</span>
    </div>

    <div class="list">
      <div v-for="item in list" :key="item.id" class="row" :class="{ 'is-off': !item.enabled }">
        <span class="row__icon" :style="{ background: item.color || 'var(--ut-primary)' }">
          {{ item.name.slice(0, 1) }}
        </span>

        <span class="row__text">
          <span class="row__name">{{ item.name }}</span>
          <span class="row__url">{{ item.url }}</span>
        </span>

        <button
          v-if="item.custom"
          class="row__act"
          type="button"
          title="编辑"
          @click="openEdit(item)"
        >
          ✎
        </button>

        <button
          v-if="item.custom"
          class="row__act is-danger"
          type="button"
          title="删除"
          @click="remove(item)"
        >
          ✕
        </button>

        <button
          class="switch"
          :class="{ 'is-on': item.enabled }"
          type="button"
          :aria-pressed="item.enabled"
          @click="toggle(item)"
        >
          <span class="switch__dot" />
        </button>
      </div>

      <button class="add" type="button" @click="openAdd">
        <span class="add__plus">＋</span>
        自定义
      </button>
    </div>

    <p class="hint">
      自定义的地址里用 <code>%s</code> 代表搜索词，例如
      <code>https://www.example.com/search?q=%s</code>，没写 <code>%s</code> 就接在末尾。
    </p>

    <Teleport to="body">
      <div v-if="dialogOpen" class="mask" @click.self="dialogOpen = false">
        <div class="dlg">
          <header class="dlg__head">
            <h3>{{ isEdit ? '编辑搜索引擎' : '自定义搜索引擎' }}</h3>
            <button class="dlg__close" type="button" title="关闭" @click="dialogOpen = false">✕</button>
          </header>

          <div class="dlg__body">
            <div class="field">
              <label class="field__label">名称</label>
              <input v-model="draft.name" class="input" type="text" maxlength="24" placeholder="例如 搜狗">
            </div>

            <div class="field">
              <label class="field__label">搜索地址</label>
              <input
                v-model="draft.url"
                class="input"
                type="text"
                placeholder="https://www.example.com/search?q=%s"
                spellcheck="false"
              >
            </div>

            <p class="dlg__tip">
              把搜索词的位置写成 <code>%s</code>，打开搜索结果时会被替换成你输入的关键词。
            </p>
          </div>

          <footer class="dlg__foot">
            <button class="ghost" type="button" @click="dialogOpen = false">取消</button>
            <button class="primary" type="button" @click="submit">{{ isEdit ? '保存' : '添加' }}</button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
  .engine-settings {
    padding: 4px 2px 24px;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
  }

  .list {
    display: grid;
    gap: 8px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-md);
    background: var(--ut-fill-3);
    transition: opacity var(--ut-dur) var(--ut-ease);
  }

  /* 停用的整行压暗，一眼看出哪些没开 */
  .row.is-off {
    opacity: 0.5;
  }

  .row__icon {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: #fff;
    font-size: 15px;
    font-weight: 600;
  }

  .row__text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }

  .row__name {
    font-size: 13.5px;
  }

  .row__url {
    overflow: hidden;
    color: var(--ut-ink-dim);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row__act {
    flex: 0 0 auto;
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    border-radius: var(--ut-radius-sm);
    color: var(--ut-ink-dim);
    font-size: 12px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .row__act:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .row__act.is-danger:hover {
    color: var(--ut-danger);
  }

  .switch {
    position: relative;
    flex: 0 0 auto;
    width: 44px;
    height: 24px;
    padding: 2px;
    border-radius: var(--ut-radius-pill);
    background: rgba(120, 120, 128, 0.32);
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .switch__dot {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    box-shadow: var(--ut-shadow-sm);
    transition: transform var(--ut-dur) var(--ut-ease);
  }

  .switch.is-on {
    background: var(--ut-accent);
  }

  .switch.is-on .switch__dot {
    transform: translateX(20px);
  }

  /* 「自定义」在列表里占一行，虚线框，样式上跟上面几条区分开 */
  .add {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 12px;
    border: 1px dashed var(--ut-line);
    border-radius: var(--ut-radius-md);
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .add:hover {
    border-color: var(--ut-accent-line);
    color: var(--ut-ink);
  }

  .add__plus {
    font-size: 15px;
  }

  .hint {
    margin: 14px 2px 0;
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.7;
  }

  code {
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--ut-fill);
    font-size: 11.5px;
  }

  /* ---------- 自定义弹窗 ---------- */
  .mask {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 90;
  }

  .dlg {
    width: min(460px, 100%);
    overflow: hidden;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-xl);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
  }

  .dlg__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 22px 12px;
    border-bottom: 1px solid var(--ut-line);
  }

  .dlg__head h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }

  .dlg__close {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border-radius: var(--ut-radius-sm);
    color: var(--ut-ink-dim);
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .dlg__close:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .dlg__body {
    padding: 16px 22px 4px;
  }

  .dlg__tip {
    margin: 0 0 16px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.7;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 11px 2px;
    border-bottom: 1px solid var(--ut-line);
  }

  .field__label {
    flex: 0 0 76px;
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  .input {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-sm);
    background: var(--ut-fill);
    font-size: 13px;
    outline: none;
    transition: border-color var(--ut-dur) var(--ut-ease);
  }

  .input:focus {
    border-color: var(--ut-accent-line);
  }

  .dlg__foot {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding: 14px 22px 18px;
    border-top: 1px solid var(--ut-line);
  }

  .ghost {
    padding: 9px 18px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-pill);
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .ghost:hover {
    border-color: var(--ut-line-strong);
    color: var(--ut-ink);
  }

  .primary {
    padding: 9px 22px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .primary:hover {
    background: var(--ut-accent-press);
  }
</style>
