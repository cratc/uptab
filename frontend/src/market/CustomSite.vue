<script setup>
import { computed, reactive, ref } from 'vue'
import { api, config } from '../api.js'
import { state, addPrivateSite, closeMarket, say } from '../store.js'

/** 游客态：没有媒体库、也不能让服务器代抓，这两处入口直接禁用。 */
const guest = computed(() => !!config.guest)

/**
 * 自定义网站。左预览右表单。
 *
 * 这里存的全是用户自己的数据（自家 items 表），不碰主题。
 * 「获取信息」由后端抓一次目标页，抓不到就让人手填，不在这儿编内容。
 */
const MODES = [
  { id: 'icon', label: '图标' },
  { id: 'text', label: '文字图标' },
  { id: 'upload', label: '本地上传' },
]

const COLORS = ['', '#24406b', '#c9a227', '#2b5fff', '#0084ff', '#d4537e', '#1d9e75', '#ba7517', '#5f5e5a']

const form = reactive({
  mode: 'icon',
  url: '',
  title: '',
  desc: '',
  icon: '',
  icons: [],
  glyph: '',
  color: '#0084ff',
  margin: 0,
})

const fetching = ref(false)
const uploading = ref(false)

const previewGlyph = computed(() => (form.glyph || (form.title || '?').slice(0, 1)))

const previewStyle = computed(() => ({
  background: form.color || '#fff',
  padding: `${form.margin}px`,
}))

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

function resetForm() {
  form.url = ''
  form.title = ''
  form.desc = ''
  form.icon = ''
  form.icons = []
  form.glyph = ''
}

async function save(keepOpen) {
  if (!form.title.trim()) {
    say('请填名称')

    return
  }

  if (!form.url.trim()) {
    say('请填网址')

    return
  }

  const done = await addPrivateSite({
    mode: form.mode,
    glyph: form.glyph,
    color: form.color,
    margin: form.margin,
    desc: form.desc,
    icon: form.icon,
    title: form.title.trim(),
    url: form.url.trim(),
  })

  if (!done) {
    return
  }

  if (keepOpen) {
    resetForm()
  } else {
    closeMarket()
  }
}
</script>

<template>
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

      <div class="field">
        <label class="field__label">网址</label>
        <div class="field__ctl">
          <input v-model="form.url" class="input" type="text" placeholder="https://" spellcheck="false">
          <button
            class="ghost"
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
          <input
            v-model.number="form.margin"
            class="range"
            type="range"
            min="0"
            max="40"
            step="1"
          >
          <button class="step" type="button" @click="bumpMargin(1)">＋</button>
          <span class="value">{{ form.margin }}</span>
        </div>
      </div>

      <footer class="foot">
        <button class="ghost" type="button" :disabled="state.busy" @click="save(true)">保存并继续</button>
        <button class="primary" type="button" :disabled="state.busy" @click="save(false)">保存</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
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

  .ghost {
    flex: 0 0 auto;
    padding: 8px 16px;
    border: 1px solid var(--ut-line);
    border-radius: 10px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    transition: border-color var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .ghost:hover {
    border-color: rgba(0, 132, 255, 0.5);
    color: var(--ut-ink);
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

  .foot {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding-top: 18px;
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

  .ghost:disabled,
  .primary:disabled {
    opacity: 0.55;
    cursor: default;
  }
</style>
