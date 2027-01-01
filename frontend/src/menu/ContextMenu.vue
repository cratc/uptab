<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  state,
  closeMenu,
  say,
  openSettings,
  openPageDialog,
  openMarket,
  openEditor, submitToUserlib, moveItem, checkLibrarySource,
  openWidgetSettings,
  removeItem,
  addToDock,
  updateItemSize,
  oneClickOpen,
  dissolveFolder,
  enterSelection,
  movePage,
  deletePage,
  downloadWallpaper,
  shuffleWallpaper,
  askConfirm,
} from '../store.js'
import { widgetOf } from '../widgets/index.js'

/**
 * 右键菜单。六套上下文，菜单项按 state.menu.type 算：
 *   wall     桌面空白：添加图标 / 批量删除 / 壁纸库 / 下载壁纸 / 设置
 *   bookmark 书签：编辑 / 加入底栏 / 删除 / 批量删除 / 修改大小
 *   widget   组件：打开 / 设置 / 删除 / 批量删除 / 修改大小
 *   folder   文件夹：一键打开 / 解散 / 批量删除 / 修改大小
 *   dock     底栏：从底栏移除
 *   page     分类（页签）：编辑分类 / 上移 / 下移 / 删除
 *
 * 只记「在哪、对着谁」，动作都回 store。位置超边界就往回收，不铺出屏幕。
 * 组件那份「打开」由该组件自己的说明决定要干什么，这里不认识任何具体组件。
 */
const SIZES = [
  { w: 1, h: 1, label: '1×1' },
  { w: 2, h: 1, label: '1×2' },
  { w: 1, h: 2, label: '2×1' },
  { w: 2, h: 2, label: '2×2' },
  { w: 4, h: 2, label: '2×4' },
]

const el = ref(null), expanded = ref(-1)
function destinations(tile) { return [...state.pages.map((page) => ({ label: `页签：${page.title}`, action: () => moveItem(tile, { pageId: page.id, parentId: 0 }) })), ...state.items.filter((one) => tile.kind === 'bookmark' && one.kind === 'folder').map((folder) => ({ label: `文件夹：${folder.title}`, action: () => moveItem(tile, { pageId: folder.page_id, parentId: folder.id }) }))] }
const pos = reactive({ left: 0, top: 0 })

/** 每个「修改大小」行算出来的子菜单位置，键是行下标。 */
const subPos = reactive({})

const target = computed(() => {
  const id = Number(state.menu.id)

  if (!id) {
    return null
  }

  return (
    state.items.find((one) => Number(one.id) === id) ||
    state.dock.find((one) => Number(one.id) === id) ||
    null
  )
})

/** 修改大小。组件只列自己支持的那几种，不套用书签那一套。 */
function sizeChildren(tile) {
  const own = tile.kind === 'widget' && widgetOf(tile) ? widgetOf(tile).sizes : null
  const list = own && own.length ? own : SIZES

  return list.map((one) => ({
    label: one.label || `${one.h}×${one.w}`,
    active: Number(tile.w) === Number(one.w) && Number(tile.h) === Number(one.h),
    action: () => updateItemSize(tile, one.w, one.h),
  }))
}

/** 组件的「打开」交给组件自己：笔记弹笔记窗口，倒计时与热榜开设置。 */
function openWidget(tile) {
  const one = widgetOf(tile)

  if (one && typeof one.onOpen === 'function') {
    one.onOpen(tile)

    return
  }

  say('这个组件没有可打开的内容')
}

const items = computed(() => {
  const type = state.menu.type
  const t = target.value

  if (type === 'wall') {
    const list = [
      { label: '添加图标', action: () => openMarket('site') },
      { label: '批量删除', action: () => enterSelection() },
      { label: '壁纸库', action: () => openMarket('wallpaper') },
    ]

    // 「一键换壁纸」开着才给这一项，开关在设置 → 壁纸设置
    if (state.settings.wall_oneclick) {
      list.push({ label: '换一张壁纸', action: () => shuffleWallpaper() })
    }

    list.push({ label: '下载壁纸', action: () => downloadWallpaper() })
    list.push({ label: '设置', action: () => openSettings('icon') })

    return list
  }

  if (type === 'bookmark' && t) {
    return [
      { label: '编辑', action: () => openEditor(t.id) },
      ...(t.source === 'library' && Number(t.site_id) > 0 ? [{ label: '查看来源与更新', action: () => checkLibrarySource(t) }] : []),
      { label: '存入我的书签库', action: () => submitToUserlib(t) },
      { label: '移动到', children: destinations(t) },
      { label: '加入底栏', action: () => addToDock(t), disabled: t.zone === 'dock' },
      { label: '删除', action: () => removeItem(t), danger: true },
      { label: '批量删除', action: () => enterSelection() },
      { label: '修改大小', children: sizeChildren(t) },
    ]
  }

  if (type === 'widget' && t) {
    return [
      { label: '打开', action: () => openWidget(t) },
      { label: '设置', action: () => openWidgetSettings(t.id) },
      { label: '删除', action: () => removeItem(t), danger: true },
      { label: '批量删除', action: () => enterSelection() },
      { label: '修改大小', children: sizeChildren(t) },
    ]
  }

  if (type === 'folder' && t) {
    return [
      { label: '一键打开', action: () => oneClickOpen(t) },
      { label: '移动到', children: destinations(t) },
      { label: '解散', action: () => dissolveFolder(t) },
      { label: '批量删除', action: () => enterSelection() },
      { label: '修改大小', children: sizeChildren(t) },
    ]
  }

  if (type === 'dock' && t) {
    return [
      ...(t.source === 'library' && Number(t.site_id) > 0 ? [{ label: '查看来源与更新', action: () => checkLibrarySource(t) }] : []),
      { label: '从底栏移除', action: () => removeItem(t), danger: true },
    ]
  }

  if (type === 'page') {
    const at = state.pages.findIndex((one) => Number(one.id) === Number(state.menu.id))

    return [
      { label: '编辑分类', action: () => openPageDialog(state.menu.id) },
      { label: '上移', action: () => movePage(state.menu.id, 'up'), disabled: at <= 0 },
      {
        label: '下移',
        action: () => movePage(state.menu.id, 'down'),
        disabled: at < 0 || at >= state.pages.length - 1,
      },
      { label: '删除', action: () => askDeletePage(state.menu.id), danger: true },
    ]
  }

  return []
})

function askDeletePage(id) {
  const page = state.pages.find((one) => Number(one.id) === Number(id))
  const count = state.items.filter((one) => Number(one.page_id) === Number(id)).length

  askConfirm({
    title: '删除页签',
    text: `确定删除「${page ? page.title : ''}」？`,
    detail: count ? `这一页还有 ${count} 个书签，会一起删掉。` : '这一页是空的。',
    okText: '删除',
    danger: true,
    onOk: () => deletePage(id),
  })
}

function run(item, index = -1) {
  if (item.children) { expanded.value = expanded.value === index ? -1 : index; return }
  if (item.disabled || item.children) {
    return
  }

  closeMenu()

  if (typeof item.action === 'function') {
    item.action()
  }
}

async function place() {
  expanded.value = -1
  // 换一套菜单前先把上一次算的子菜单位置丢掉，免得张冠李戴。
  for (const key of Object.keys(subPos)) {
    delete subPos[key]
  }

  pos.left = state.menu.x
  pos.top = state.menu.y

  await nextTick()

  const node = el.value

  if (!node) {
    return
  }

  const pad = 10

  if (pos.left + node.offsetWidth > window.innerWidth - pad) {
    pos.left = Math.max(pad, window.innerWidth - pad - node.offsetWidth)
  }

  if (pos.top + node.offsetHeight > window.innerHeight - pad) {
    pos.top = Math.max(pad, window.innerHeight - pad - node.offsetHeight)
  }

  placeSubmenus(node, pad)
}

/**
 * 「修改大小」那层子菜单。默认挂在行的右侧往外展开，可菜单被顶到屏幕右边时
 * 子菜单必然伸到屏幕外 —— 所以就着每一行的实际位置现算一次：
 * 右边放不下翻到左边，下边放不下往上提，上下都顶不出屏幕。
 *
 * 子菜单是用 visibility:hidden 藏在行里的（不是 display:none），量得到尺寸。
 */
function placeSubmenus(node, pad) {
  const gap = 4

  node.querySelectorAll('.ctx__row').forEach((row, index) => {
    const sub = row.querySelector('.ctx__sub')

    if (!sub) {
      return
    }

    const rect = row.getBoundingClientRect()
    const width = sub.offsetWidth
    const height = sub.offsetHeight
    const limitX = window.innerWidth - pad
    const limitY = window.innerHeight - pad

    const left = rect.right + gap + width > limitX ? -(width + gap) : rect.width + gap

    // -6 是 CSS 里给的那点上溢量，先照它来，再按上下边界收一收。
    let top = -6

    if (rect.top + top + height > limitY) {
      top = limitY - height - rect.top
    }

    if (rect.top + top < pad) {
      top = pad - rect.top
    }

    subPos[index] = { left: `${left}px`, top: `${top}px` }
  })
}

watch(
  () => [state.menu.open, state.menu.x, state.menu.y, state.menu.type, state.menu.id],
  () => {
    if (state.menu.open) {
      place()
    }
  },
  { immediate: true }
)

function onKey(event) {
  if (event.key === 'Escape' && state.menu.open) {
    closeMenu()
  }
}

function onScroll() {
  if (state.menu.open) {
    closeMenu()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', onScroll)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onScroll)
})
</script>

<template>
  <Teleport to="body">
    <template v-if="state.menu.open">
      <div class="ctx-veil" @pointerdown="closeMenu" @contextmenu.prevent="closeMenu" />

      <div ref="el" class="ctx" :style="{ left: `${pos.left}px`, top: `${pos.top}px` }">
        <div
          v-for="(item, index) in items"
          :key="index"
          class="ctx__row"
          :class="{ 'is-danger': item.danger, 'is-off': item.disabled, 'is-expanded': expanded === index }"
        >
          <button class="ctx__item" type="button" :disabled="item.disabled" @click="run(item, index)" :aria-expanded="item.children ? expanded === index : undefined">
            <span class="ctx__label">{{ item.label }}</span>
            <span v-if="item.children" class="ctx__caret">›</span>
          </button>

          <div v-if="item.children" class="ctx__sub" :style="subPos[index]">
            <button
              v-for="(child, key) in item.children"
              :key="key"
              class="ctx__item"
              :class="{ 'is-on': child.active }"
              type="button"
              @click="run(child)"
            >
              {{ child.label }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </Teleport>
</template>

<style scoped>
  .ctx-veil {
    position: fixed;
    inset: 0;
    /* 菜单已传送到 body，需高于 WordPress 桌面挂载点（1000）。 */
    z-index: 1050;
  }

  .ctx {
    position: fixed;
    z-index: 1051;
    min-width: 168px;
    padding: 6px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-lg);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    animation: ctx-fade var(--ut-dur) var(--ut-ease);
  }

  /* 菜单是 v-if 重挂载的，靠这一条给个淡入。只用透明度，不动 transform —— 位置是 JS 算的，缩放会干扰量算。 */
  @keyframes ctx-fade {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .ctx__row {
    position: relative;
  }

  .ctx__item {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 9px 12px;
    border-radius: 9px;
    color: var(--ut-ink);
    font-size: 13px;
    text-align: left;
    white-space: nowrap;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .ctx__item:hover {
    background: var(--ut-fill-press);
  }

  .ctx__row.is-danger .ctx__item:hover {
    background: var(--ut-danger);
    color: #fff;
  }

  .ctx__row.is-off .ctx__item {
    color: var(--ut-ink-dim);
    opacity: 0.5;
    cursor: default;
  }

  .ctx__row.is-off .ctx__item:hover {
    background: none;
  }

  .ctx__item.is-on {
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
  }

  .ctx__caret {
    color: var(--ut-ink-dim);
    font-size: 13px;
  }

  /*
   * 修改大小的子菜单：悬停主项时展开。
   *
   * 位置（left/top）由 placeSubmenus() 按行的实际位置算好写进行内联 style，
   * 这里给的是没算出来之前的兜底值 —— 也就是"挂到行右边"。
   * 用 visibility 藏而不是 display:none，是为了让它保有盒模型尺寸，
   * 打开菜单时能量出宽高，才好在贴边时翻边/上提。
   */
  .ctx__sub {
    position: absolute;
    top: -6px;
    left: calc(100% + 4px);
    visibility: hidden;
    min-width: 118px;
    padding: 6px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-lg);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
  }

  .ctx__row:hover .ctx__sub {
    visibility: visible;
  }
.ctx__row.is-expanded>.ctx__sub{visibility:visible;opacity:1;pointer-events:auto}
@media(pointer:coarse),(max-width:768px){.ctx{max-width:calc(100vw - 20px);max-height:80dvh;overflow:auto}.ctx__sub{display:none;position:static!important;visibility:visible;opacity:1;transform:none;min-width:0;box-shadow:none;max-height:35dvh;overflow:auto}.ctx__row.is-expanded>.ctx__sub{display:block}.ctx__item{min-height:44px;white-space:normal}}
</style>
