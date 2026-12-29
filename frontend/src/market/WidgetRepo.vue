<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { addWidget, loadWidgetCounts, state } from '../store.js'
import { widgets } from '../widgets/index.js'

/**
 * 小组件仓库。
 *
 * 卡片不写死：名字、说明、分类、能用的尺寸、预览长什么样，全来自组件自己目录里那份说明。
 * 所以「上一批新组件」在这里不用改代码，它自己就出现了。
 *
 * 预览是真的把这个组件的磁贴渲一遍（preview 模式：不联网、不拖拽），
 * 左右箭头切换尺寸，看到的就是加上墙之后的样子。
 */
const ICON = 81
const GAP = 45
const BOX = { w: 292, h: 128 }

const cat = ref('全部')
const keyword = ref('')
const picks = reactive({})

const categories = computed(() => {
  const set = []

  widgets.forEach((one) => {
    if (one.category && !set.includes(one.category)) {
      set.push(one.category)
    }
  })

  return ['全部'].concat(set)
})

const list = computed(() => {
  const word = keyword.value.trim().toLowerCase()

  return widgets.filter((one) => {
    if (cat.value !== '全部' && one.category !== cat.value) {
      return false
    }

    if (!word) {
      return true
    }

    return `${one.label} ${one.desc}`.toLowerCase().includes(word)
  })
})

onMounted(() => {
  loadWidgetCounts()
})

function sizesOf(widget) {
  return widget.sizes && widget.sizes.length ? widget.sizes : [{ w: 1, h: 1, label: '1×1' }]
}

function current(widget) {
  const sizes = sizesOf(widget)
  const at = Number(picks[widget.type]) || 0

  return sizes[at < sizes.length ? at : 0]
}

function step(widget, dir) {
  const sizes = sizesOf(widget)
  const at = Number(picks[widget.type]) || 0

  picks[widget.type] = (at + dir + sizes.length) % sizes.length
}

function pickSize(widget, at) {
  picks[widget.type] = at
}

/** 这个尺寸占多少像素。预览要照原样铺开，再整体缩放到框里。 */
function pixelSize(size) {
  const w = Number(size.w) || 1
  const h = Number(size.h) || 1

  return { w: w * ICON + (w - 1) * GAP, h: h * ICON + (h - 1) * GAP }
}

function frameStyle(widget) {
  const size = current(widget)
  const need = pixelSize(size)
  const scale = Math.min(1, BOX.w / need.w, BOX.h / need.h)

  return {
    width: `${need.w}px`,
    height: `${need.h}px`,
    // 绝对定位 + 居中缩放：磁贴的真实占格尺寸不参与外面的排版，
    // 否则 2×4 这种大尺寸会把卡片撑变形。
    transform: `translate(-50%, -50%) scale(${scale})`,
  }
}

function fakeTile(widget) {
  const size = current(widget)

  return {
    id: -1,
    kind: 'widget',
    title: widget.label,
    page_id: 0,
    w: Number(size.w) || 1,
    h: Number(size.h) || 1,
    payload: { widget_type: widget.type, config: { ...(widget.defaults || {}) } },
  }
}

function countOf(type) {
  return Number(state.widgetCounts[type]) || 0
}

function add(widget) {
  addWidget(widget, current(widget))
}
</script>

<template>
  <div class="repo">
    <div class="repo__head">
      <div class="cats">
        <button
          v-for="one in categories"
          :key="one"
          class="cats__item"
          :class="{ 'is-on': cat === one }"
          type="button"
          @click="cat = one"
        >
          {{ one }}
        </button>
      </div>

      <input v-model="keyword" class="search" type="search" placeholder="搜索小组件" spellcheck="false">
    </div>

    <p v-if="!list.length" class="blank">这一栏还没有组件。</p>

    <div v-else class="cards">
      <article v-for="widget in list" :key="widget.type" class="card">
        <header class="card__head">
          <p class="card__name">{{ widget.label }}</p>
          <p class="card__desc">{{ widget.desc }}</p>
        </header>

        <div class="preview">
          <button class="preview__arrow" type="button" title="上一个尺寸" @click="step(widget, -1)">‹</button>

          <div class="preview__box">
            <div class="preview__frame" :style="frameStyle(widget)">
              <component :is="widget.component" :tile="fakeTile(widget)" preview />
            </div>
          </div>

          <button class="preview__arrow" type="button" title="下一个尺寸" @click="step(widget, 1)">›</button>
        </div>

        <div class="sizes">
          <button
            v-for="(size, at) in sizesOf(widget)"
            :key="size.label"
            class="sizes__item"
            :class="{ 'is-on': current(widget).label === size.label }"
            type="button"
            @click="pickSize(widget, at)"
          >
            {{ size.label }}
          </button>
        </div>

        <footer class="card__foot">
          <span class="card__count">
            {{ countOf(widget.type) ? `已添加 ${countOf(widget.type)}` : '还没人添加' }}
          </span>

          <button class="card__add" type="button" :disabled="state.busy" @click="add(widget)">
            ＋ 添加
          </button>
        </footer>
      </article>
    </div>
  </div>
</template>

<style scoped>
  .repo {
    display: grid;
    gap: 14px;
  }

  .repo__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .cats {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: 999px;
    background: var(--ut-fill-3);
  }

  .cats__item {
    padding: 6px 16px;
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .cats__item.is-on {
    background: #fff;
    color: var(--ut-ink);
    box-shadow: var(--ut-shadow-sm);
  }

  .search {
    width: 190px;
    padding: 8px 14px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    background: var(--ut-fill);
    font-size: 13px;
    outline: none;
  }

  .search:focus {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .blank {
    margin: 40px 0;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: center;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .card {
    display: grid;
    gap: 10px;
    padding: 14px;
    border: 1px solid var(--ut-line);
    border-radius: 16px;
    background: var(--ut-fill-3);
  }

  .card__head {
    display: grid;
    gap: 3px;
  }

  .card__name {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  .card__desc {
    margin: 0;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .preview {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border-radius: 12px;
    background: var(--ut-fill-2);
  }

  .preview__arrow {
    flex: 0 0 auto;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    color: var(--ut-ink-dim);
    font-size: 15px;
    line-height: 1;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .preview__arrow:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .preview__box {
    position: relative;
    flex: 1;
    height: 132px;
    overflow: hidden;
  }

  .preview__frame {
    position: absolute;
    top: 50%;
    left: 50%;
    transform-origin: center;
  }

  /* 预览里的磁贴不在网格里，占格样式不生效，这里让它铺满算出来的框 */
  .preview__frame :deep(.wtile) {
    width: 100%;
    height: 100%;
  }

  .sizes {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .sizes__item {
    padding: 4px 12px;
    border: 1px solid var(--ut-line);
    border-radius: 999px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease), border-color var(--ut-dur) var(--ut-ease);
  }

  .sizes__item.is-on {
    border-color: transparent;
    background: #fff;
    color: var(--ut-ink);
    box-shadow: var(--ut-shadow-sm);
  }

  .card__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .card__count {
    color: var(--ut-ink-dim);
    font-size: 12px;
  }

  .card__add {
    padding: 7px 16px;
    border-radius: 999px;
    background: var(--ut-primary);
    color: #fff;
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .card__add:hover {
    background: var(--ut-accent-press);
  }

  .card__add:disabled {
    opacity: 0.55;
    cursor: default;
  }
</style>
