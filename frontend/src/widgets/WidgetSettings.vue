<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { closeWidgetSettings, saveWidgetConfig, state, widgetEditTarget } from '../store.js'
import { widgetOf } from './index.js'

/**
 * 组件设置弹窗（右键组件 →「设置」）。
 *
 * 表单不在这里写死：每一项都由组件自己的说明提供（widgets/某组件/index.js 的 fields），
 * 所以加一个组件、改一个组件的设置项，都不用动这个文件。
 */
const draft = reactive({})
const touched = ref(false)

const target = computed(() => widgetEditTarget.value)
const widget = computed(() => (target.value ? widgetOf(target.value) : null))
const fields = computed(() => (widget.value && widget.value.fields) || [])

watch(
  [target, fields],
  () => {
    Object.keys(draft).forEach((key) => delete draft[key])

    if (!target.value || !widget.value) {
      return
    }

    const config = (target.value.payload && target.value.payload.config) || {}
    const defaults = widget.value.defaults || {}

    fields.value.forEach((field) => {
      draft[field.key] = config[field.key] !== undefined ? config[field.key] : defaults[field.key]
    })

    touched.value = false
  },
  { immediate: true }
)

function onInput() {
  touched.value = true
}

function save() {
  if (!target.value) {
    return
  }

  saveWidgetConfig(target.value, { ...draft })
}

function reset() {
  if (!widget.value) {
    return
  }

  const defaults = widget.value.defaults || {}

  fields.value.forEach((field) => {
    draft[field.key] = defaults[field.key]
  })

  touched.value = true
}
</script>

<template>
  <Teleport to="body">
    <div v-if="target" class="mask" @click.self="closeWidgetSettings">
      <div class="dlg" v-dialog-focus="closeWidgetSettings" role="dialog" aria-modal="true" aria-label="组件设置">
        <header class="dlg__head">
          <h3>{{ (widget && widget.label) || target.title }} · 设置</h3>
          <button class="dlg__close" type="button" title="关闭" @click="closeWidgetSettings">✕</button>
        </header>

        <div class="dlg__body ut-scroll">
          <component v-if="widget?.settingsComponent" :is="widget.settingsComponent" :draft="draft" @change="onInput" />
          <p v-if="!fields.length" class="note">这个组件没有可调项。</p>

          <div v-for="field in fields" :key="field.key" class="field">
            <label class="field__label">{{ field.label }}</label>

            <div class="field__ctl">
              <select
                v-if="field.type === 'select'"
                v-model="draft[field.key]"
                class="input"
                @change="onInput"
              >
                <option v-for="opt in field.options" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>

              <input
                v-else-if="field.type === 'datetime'"
                v-model="draft[field.key]"
                class="input"
                type="datetime-local"
                @input="onInput"
              >

              <input
                v-else-if="field.type === 'number'"
                v-model.number="draft[field.key]"
                class="input is-narrow"
                type="number"
                :min="field.min"
                :max="field.max"
                step="1"
                @input="onInput"
              >

              <input
                v-else
                v-model="draft[field.key]"
                class="input"
                type="text"
                :placeholder="field.placeholder || ''"
                spellcheck="false"
                @input="onInput"
              >
            </div>
          </div>

          <p v-if="widget && widget.hint" class="tip">{{ widget.hint }}</p>
        </div>

        <footer class="dlg__foot">
          <button v-if="fields.length" class="link" type="button" @click="reset">恢复默认</button>
          <span class="grow" />
          <button class="ghost" type="button" @click="closeWidgetSettings">取消</button>
          <button class="primary" type="button" :disabled="state.busy" @click="save">保存</button>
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

  .dlg {
    width: min(520px, 100%);
    max-height: min(720px, 100%);
    display: flex;
    flex-direction: column;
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

  .note,
  .tip {
    margin: 0 0 14px;
    padding: 12px 14px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-md);
    background: var(--ut-accent-weak);
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.65;
  }

  .tip {
    background: rgba(255, 255, 255, 0.04);
  }

  .field {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 11px 2px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  }

  .field__label {
    flex: 0 0 88px;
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
    background: rgba(0, 0, 0, 0.24);
    font-size: 13px;
    outline: none;
    transition: border-color var(--ut-dur) var(--ut-ease);
  }

  .input:focus {
    border-color: var(--ut-accent-line);
  }

  .input.is-narrow {
    flex: 0 0 120px;
  }

  .dlg__foot {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 22px 18px;
    border-top: 1px solid var(--ut-line);
  }

  .grow {
    flex: 1;
  }

  .link {
    color: var(--ut-danger);
    font-size: 12.5px;
  }

  .link:hover {
    text-decoration: underline;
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

  .primary:disabled {
    opacity: 0.55;
    cursor: default;
  }
</style>
