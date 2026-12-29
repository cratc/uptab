<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { state, closePageDialog, savePageDialog } from '../store.js'
import { CATEGORY_ICONS } from '../data/categoryIcons.js'
import IconGlyph from './IconGlyph.vue'

/**
 * 「添加分类」/「编辑分类」弹窗。
 *
 * 左栏九宫格挑图标（就这九個，不再多），右栏是预览 + 随机 + 名称。
 * 新建和编辑共用同一个壳，只看 state.pageDialog.id 是不是 0 来换标题与提交去向。
 *
 * 顺带把原来「就地改名的输入框」替掉了：侧栏那排现在是图标块，
 * 名字改起来还是在弹窗里舒服。
 */
const title = ref('')
const icon = ref('')
const busy = ref(false)
const inputEl = ref(null)

const open = computed(() => !!state.pageDialog.open)
const isEdit = computed(() => Number(state.pageDialog.id) > 0)

// 每次打开都把表单重置成当前这一条的值，免得看到上一条的残留
watch(open, async (on) => {
  if (!on) {
    return
  }

  title.value = state.pageDialog.title || ''
  icon.value = state.pageDialog.icon || ''
  busy.value = false

  await nextTick()

  if (inputEl.value) {
    inputEl.value.focus()
    inputEl.value.select()
  }
})

/** 随机换一个图标。刻意避开当前这个 —— 按一下没变化等于没按。 */
function shuffle() {
  const others = CATEGORY_ICONS.filter((one) => one.id !== icon.value)
  const pool = others.length ? others : CATEGORY_ICONS
  const pick = pool[Math.floor(Math.random() * pool.length)]

  icon.value = pick.id
}

async function submit() {
  if (busy.value) {
    return
  }

  busy.value = true

  try {
    await savePageDialog(title.value, icon.value)
  } finally {
    busy.value = false
  }
}

function onKey(event) {
  if (event.key === 'Escape' && open.value) {
    closePageDialog()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="open" class="mask" @click.self="closePageDialog">
    <div class="dialog">
      <h2 class="dialog__head">{{ isEdit ? '编辑分类' : '添加分类' }}</h2>

      <div class="dialog__body">
        <div class="picker">
          <button
            v-for="one in CATEGORY_ICONS"
            :key="one.id"
            class="picker__item"
            :class="{ 'is-on': one.id === icon }"
            type="button"
            :title="one.label"
            @click="icon = one.id"
          >
            <IconGlyph :icon="one.id" :size="26" />
          </button>
        </div>

        <div class="side">
          <span class="preview">
            <IconGlyph :icon="icon" :size="40" :stroke="1.6" />
          </span>

          <button class="ghost is-wide" type="button" @click="shuffle">随机图标</button>

          <input
            ref="inputEl"
            v-model="title"
            class="name"
            type="text"
            maxlength="40"
            placeholder="分类名称"
            spellcheck="false"
            @keydown.enter.prevent="submit"
          >

          <p class="from">手绘 SVG，不依赖外部图标库</p>

          <div class="acts">
            <button class="ghost" type="button" @click="closePageDialog">取消</button>
            <button class="primary" type="button" :disabled="busy" @click="submit">确定</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .mask {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 40px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 62;
  }

  .dialog {
    width: min(560px, 100%);
    padding: 22px 24px 20px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-xl);
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-lg);
  }

  .dialog__head {
    margin: 0 0 16px;
    font-size: 17px;
    font-weight: 600;
  }

  .dialog__body {
    display: grid;
    grid-template-columns: 1fr 208px;
    gap: 18px;
    align-items: start;
  }

  /*
   * 九宫格。九个图标刚好三行三列，不用滚动 ——
   * 这也是就要九个的原因：再多就得在弹窗里滚，反而不好挑。
   */
  .picker {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-lg);
    background: var(--ut-fill-3);
  }

  .picker__item {
    height: 56px;
    display: grid;
    place-items: center;
    border: 1px solid transparent;
    border-radius: var(--ut-radius-md);
    background: #fff;
    color: var(--ut-ink-dim);
    transition: color var(--ut-dur) var(--ut-ease), background var(--ut-dur) var(--ut-ease),
      border-color var(--ut-dur) var(--ut-ease);
  }

  .picker__item:hover {
    background: var(--ut-fill);
    color: var(--ut-ink);
  }

  .picker__item.is-on {
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 100%;
  }

  .preview {
    width: 84px;
    height: 84px;
    margin: 2px auto 0;
    display: grid;
    place-items: center;
    border: 2px solid var(--ut-line-strong);
    border-radius: 50%;
    color: var(--ut-ink);
  }

  .ghost {
    flex: 1;
    padding: 10px 14px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-pill);
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: color var(--ut-dur) var(--ut-ease), border-color var(--ut-dur) var(--ut-ease);
  }

  .ghost:hover {
    color: var(--ut-ink);
    border-color: var(--ut-line-strong);
  }

  .ghost.is-wide {
    flex: 0 0 auto;
    width: 100%;
  }

  .name {
    width: 100%;
    padding: 11px 16px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-md);
    background: var(--ut-fill);
    color: var(--ut-ink);
    font-size: 13.5px;
    outline: none;
  }

  .name:focus {
    border-color: var(--ut-accent-line);
  }

  .from {
    margin: 0;
    color: var(--ut-ink-dim);
    font-size: 12px;
    line-height: 1.5;
    text-align: center;
  }

  /* 推到底部，跟左栏九宫格的下沿大致齐 */
  .acts {
    display: flex;
    gap: 10px;
    margin-top: auto;
    padding-top: 6px;
  }

  .primary {
    flex: 1;
    padding: 10px 14px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
    font-size: 13.5px;
    font-weight: 600;
    transition: opacity var(--ut-dur) var(--ut-ease);
  }

  .primary:disabled {
    opacity: 0.6;
  }
</style>
