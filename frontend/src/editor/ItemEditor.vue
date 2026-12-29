<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { api, config } from '../api.js'
import { state, editTarget, closeEditor, saveItemEdit, submitToUserlib, say } from '../store.js'

/** 游客态：没有媒体库、也不能让服务器代抓，这两处入口直接禁用。 */
const guest = computed(() => !!config.guest)

/**
 * 书签编辑弹窗。右键书签 →「编辑」打开。
 *
 * 版式与市场里的「自定义网站」（market/CustomSite.vue）保持一致：
 * 左栏一张「效果预览」卡片，右栏表单，字段顺序也照它来
 * （图标 → 网址 → 名称 → 描述 → 底色 → 边距）。
 *
 * 不论来源，名称、网址、描述、图标（三种来源）、底色、边距都能改。
 * 从共享库加来的那条在添加时就复制了一份自己的副本，改它不碰主题。
 */
const MODES = [
  { id: 'icon', label: '图标' },
  { id: 'text', label: '文字图标' },
  { id: 'upload', label: '本地上传' },
]

// 第一个是「无底色」：磁贴上就是白底 + 深色字。
const COLORS = ['', '#24406b', '#c9a227', '#2b5fff', '#0084ff', '#d4537e', '#1d9e75', '#ba7517', '#5f5e5a']

const form = reactive({
  mode: 'icon',
  title: '',
  url: '',
  desc: '',
  icon: '',
  icons: [],
  glyph: '',
  color: '#0084ff',
  margin: 0,
})

const fetching = ref(false)
const uploading = ref(false)

const open = computed(() => !!editTarget.value)
const isLibrary = computed(() => !!editTarget.value && editTarget.value.source === 'library')

const previewGlyph = computed(() => form.glyph || (form.title || '?').slice(0, 1))
const previewStyle = computed(() => ({ background: form.color || '#fff', padding: `${form.margin}px` }))

watch(
  editTarget,
  (item) => {
    if (!item) {
      return
    }

    const payload = item.payload || {}

    form.mode = payload.mode || (item.icon ? 'icon' : 'text')
    form.title = item.title || ''
    form.url = item.url || ''
    form.desc = payload.desc || ''
    form.icon = item.icon || ''
    form.icons = []
    form.glyph = payload.glyph || ''
    // 没存过底色就留空：磁贴上是白底 + 深色字，预览得跟着一致，
    // 不然一编辑保存，就把原本白底的书签染成了墨蓝。
    form.color = payload.color || ''
    form.margin = Number(payload.margin) || 0
  },
  { immediate: true }
)

/** 重新抓一次目标页的标题/图标，只补空，抓到什么算什么。 */
async function fetchInfo() {
  const url = form.url.trim()

  if (!url) {
    say('先填网址再获取')

    return
  }

  fetching.value = true

  try {
    const res = await api.libraryFetch(url)

    if (!res || !res.ok) {
      say((res && res.message) || '没抓到，手动填一下吧')

      return
    }

    if (!form.title && res.title) {
      form.title = res.title
    }

    if (!form.desc && res.desc) {
      form.desc = res.desc
    }

    form.icons = Array.isArray(res.icons) ? res.icons : []

    if (!form.icon && form.icons.length) {
      form.icon = form.icons[0]
    }

    say('信息已填好，可以改')
  } catch (err) {
    say(err.message || '获取失败')
  } finally {
    fetching.value = false
  }
}

async function onFile(event) {
  const file = event.target.files && event.target.files[0]

  if (!file) {
    return
  }

  uploading.value = true

  try {
    const res = await api.uploadMedia(file)

    if (res && res.source_url) {
      form.icon = res.source_url
      form.mode = 'upload'
      say('图标已上传')
    } else {
      say('上传没有拿到地址')
    }
  } catch (err) {
    say(err.message || '上传失败，可能这个账号没有上传权限')
  } finally {
    uploading.value = false
    event.target.value = ''
  }
}

function bumpMargin(delta) {
  form.margin = Math.min(40, Math.max(0, Number(form.margin) + delta))
}

/** 把这枚书签存进自己的私有书签库。库里同网址去重，重复后端会挡回来。 */
function submit() {
  if (editTarget.value) {
    submitToUserlib(editTarget.value)
  }
}

function save() {
  if (!form.title.trim()) {
    say('请填名称')

    return
  }

  if (!form.url.trim()) {
    say('请填网址')

    return
  }

  saveItemEdit(editTarget.value, {
    title: form.title.trim(),
    url: form.url.trim(),
    desc: form.desc,
    icon: form.icon,
    mode: form.mode,
    glyph: form.glyph,
    color: form.color,
    margin: form.margin,
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="mask" @click.self="closeEditor">
      <div class="dlg">
        <header class="dlg__head">
          <h3>编辑书签</h3>
          <button class="dlg__close" type="button" title="关闭" @click="closeEditor">✕</button>
        </header>

        <div class="dlg__body ut-scroll">
          <p v-if="isLibrary" class="note">
            这条是从共享库复制过来的，已经是你自己的一份 —— 改它只改你这里，不会动主题那边的网址库。
          </p>

          <div class="custom">
            <aside class="side">
              <p class="side__label">效果预览</p>

              <span class="side__block" :style="previewStyle">
                <img v-if="form.icon && form.mode !== 'text'" class="side__img" :src="form.icon" alt="">
                <span v-else class="side__glyph" :class="{ 'is-plain': !form.color }">{{ previewGlyph }}</span>
              </span>

              <p class="side__name">{{ form.title || '名称' }}</p>

              <div v-if="form.mode === 'icon' && form.icons.length" class="side__cand">
                <button
                  v-for="item in form.icons"
                  :key="item"
                  class="cand"
                  :class="{ 'is-on': item === form.icon }"
                  type="button"
                  @click="form.icon = item"
                >
                  <img :src="item" alt="">
                </button>
              </div>
            </aside>

            <section class="form">
              <div class="field">
                <label class="field__label">图标</label>
                <div class="field__ctl">
                  <div class="seg">
                    <button
                      v-for="item in MODES"
                      :key="item.id"
                      type="button"
                      :class="{ 'is-on': form.mode === item.id }"
                      @click="form.mode = item.id"
                    >
                      {{ item.label }}
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="form.mode === 'text'" class="field">
                <label class="field__label">文字</label>
                <div class="field__ctl">
                  <input v-model="form.glyph" class="input is-narrow" type="text" maxlength="2" placeholder="留空取名称首字">
                </div>
              </div>

              <div v-if="form.mode === 'upload'" class="field">
                <label class="field__label">图片</label>
                <div class="field__ctl">
                  <label class="upload">
                    <input type="file" accept="image/*" :disabled="uploading || guest" @change="onFile">
                    <span>{{ guest ? '登录后可上传' : (uploading ? '上传中…' : (form.icon ? '换一张' : '选一张本地图片')) }}</span>
                  </label>
                </div>
              </div>

              <div v-if="form.mode === 'icon'" class="field">
                <label class="field__label">图标地址</label>
                <div class="field__ctl">
                  <input v-model="form.icon" class="input" type="text" placeholder="https://…/favicon.png" spellcheck="false">
                </div>
              </div>

              <div class="field">
                <label class="field__label">网址</label>
                <div class="field__ctl">
                  <input v-model="form.url" class="input" type="text" placeholder="https://" spellcheck="false">
                  <button
                    class="ghost is-fetch"
                    type="button"
                    :disabled="fetching || guest"
                    :title="guest ? '游客模式不能自动抓取，登录后可用' : ''"
                    @click="fetchInfo"
                  >
                    {{ guest ? '登录后可获取' : (fetching ? '获取中…' : '获取信息') }}
                  </button>
                </div>
              </div>

              <div class="field">
                <label class="field__label">名称</label>
                <div class="field__ctl">
                  <input v-model="form.title" class="input" type="text" maxlength="60" placeholder="显示在图标下方">
                </div>
              </div>

              <div class="field">
                <label class="field__label">描述</label>
                <div class="field__ctl">
                  <input v-model="form.desc" class="input" type="text" maxlength="120" placeholder="一句话，可以留空">
                </div>
              </div>

              <div class="field">
                <label class="field__label">图标底色</label>
                <div class="field__ctl">
                  <div class="colors">
                    <button
                      v-for="item in COLORS"
                      :key="item || 'none'"
                      class="dot"
                      :class="{ 'is-on': form.color === item }"
                      type="button"
                      :title="item || '无底色'"
                      :style="{ background: item || '#ffffff' }"
                      @click="form.color = item"
                    />
                    <label class="dot is-custom" :style="{ background: form.color || '#ffffff' }">
                      <input v-model="form.color" type="color">
                    </label>
                  </div>
                </div>
              </div>

              <div class="field">
                <label class="field__label">图标边距</label>
                <div class="field__ctl">
                  <button class="step" type="button" @click="bumpMargin(-1)">−</button>
                  <input v-model.number="form.margin" class="range" type="range" min="0" max="40" step="1">
                  <button class="step" type="button" @click="bumpMargin(1)">＋</button>
                  <span class="value">{{ form.margin }}</span>
                </div>
              </div>
            </section>
          </div>
        </div>

        <footer class="dlg__foot">
          <button
            class="library"
            type="button"
            :disabled="state.busy"
            title="把这枚书签存进自己的私有书签库"
            @click="submit"
          >
            存入我的书签库
          </button>

          <div class="dlg__foot-end">
            <button class="ghost" type="button" @click="closeEditor">取消</button>
            <button class="primary" type="button" :disabled="state.busy" @click="save">保存</button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
  .mask {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 88;
  }

  /* 两栏版式照 market/CustomSite.vue 来，所以弹窗得放宽。
     左栏 216 + 间距 22 + 表单 500 左右，760 正合适。 */
  .dlg {
    width: min(760px, 100%);
    max-height: min(760px, 100%);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--ut-line);
    border-radius: 20px;
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-lg);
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
    border-radius: 9px;
    color: var(--ut-ink-dim);
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .dlg__close:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .dlg__body {
    flex: 1;
    min-height: 0;
    padding: 16px 22px 6px;
  }

  .note {
    margin: 0 0 14px;
    padding: 12px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 12px;
    background: rgba(0, 132, 255, 0.1);
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.65;
  }

  /* ---------- 左预览 / 右表单：与市场「自定义网站」同一套骨架 ---------- */
  .custom {
    display: grid;
    grid-template-columns: 216px 1fr;
    gap: 22px;
    padding-top: 4px;
  }

  .side {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: 12px;
    padding: 20px 16px;
    border: 1px solid var(--ut-line);
    border-radius: 16px;
    background: var(--ut-fill-3);
  }

  .side__label {
    margin: 0;
    color: var(--ut-ink-dim);
    font-size: 12px;
    letter-spacing: 0.12em;
  }

  .side__block {
    width: 84px;
    height: 84px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 16px;
    box-shadow: var(--ut-shadow-md);
  }

  .side__img {
    width: 52px;
    height: 52px;
    object-fit: contain;
  }

  .side__glyph {
    color: #fff;
    font-size: 30px;
    font-weight: 600;
    line-height: 1;
  }

  /* 无底色 = 白底，字得换成深色才看得见。 */
  .side__glyph.is-plain {
    color: var(--ut-primary);
  }

  .side__name {
    margin: 0;
    font-size: 13px;
    text-align: center;
    word-break: break-all;
  }

  .side__cand {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }

  .cand {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ut-line);
    border-radius: 9px;
    background: #fff;
    transition: border-color var(--ut-dur) var(--ut-ease);
  }

  .cand img {
    width: 20px;
    height: 20px;
    object-fit: contain;
  }

  .cand.is-on {
    border-color: var(--ut-accent);
    box-shadow: 0 0 0 2px rgba(0, 132, 255, 0.35);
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

  .field__ctl {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .input {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    border: 1px solid var(--ut-line);
    border-radius: 10px;
    background: var(--ut-fill);
    font-size: 13px;
    outline: none;
    transition: border-color var(--ut-dur) var(--ut-ease);
  }

  .input:focus {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .input:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .input.is-narrow {
    flex: 0 0 120px;
  }

  .seg {
    display: inline-flex;
    padding: 3px;
    border-radius: 999px;
    background: var(--ut-fill);
  }

  .seg button {
    padding: 6px 16px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .seg button.is-on {
    background: var(--ut-primary);
    color: #fff;
  }

  .upload {
    display: inline-flex;
    align-items: center;
    padding: 8px 16px;
    border: 1px dashed var(--ut-line);
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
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

  .colors {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .dot {
    width: 24px;
    height: 24px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    border-radius: 50%;
    transition: box-shadow var(--ut-dur) var(--ut-ease);
  }

  .dot:hover {
    box-shadow: 0 0 0 3px var(--ut-accent-weak);
  }

  .dot.is-on {
    box-shadow: 0 0 0 2px rgba(0, 132, 255, 0.6);
  }

  .dot.is-custom {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
  }

  .dot.is-custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .step {
    width: 28px;
    height: 28px;
    display: grid;
    place-items: center;
    border: 1px solid var(--ut-line);
    border-radius: 8px;
    color: var(--ut-ink-dim);
    font-size: 14px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .step:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .range {
    flex: 1;
    height: 4px;
    appearance: none;
    border-radius: 999px;
    background: var(--ut-fill-2);
    outline: none;
  }

  .range::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--ut-accent);
    cursor: pointer;
    box-shadow: var(--ut-shadow-sm);
  }

  .value {
    width: 32px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    text-align: right;
  }

  .dlg__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 22px 18px;
    border-top: 1px solid var(--ut-line);
  }

  .dlg__foot-end {
    display: flex;
    gap: 10px;
    margin-left: auto;
  }

  .library {
    padding: 9px 16px;
    border: 1px dashed var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .library:hover:not(:disabled) {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .library:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .ghost {
    padding: 9px 18px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  /* 表单行里的「获取信息」跟底部按钮不是一个尺寸，单独收一收。 */
  .ghost.is-fetch {
    flex: 0 0 auto;
    padding: 8px 16px;
    border-radius: 10px;
    font-size: 12.5px;
  }

  .ghost:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
  }

  .ghost:disabled {
    opacity: 0.55;
    cursor: default;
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
</style>
