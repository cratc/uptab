/**
 * 拖拽。指针事件自己写，不引库。
 *
 * 按下不立刻算拖：动过 6px 才算，没动就是点击，点开网址、点开文件夹照常。
 * 拖起来之后浮层跟手（浮层 pointer-events: none），指针下面是哪个落点由
 * elementFromPoint 找，元素上带 data-drop-kind 的就是候选：
 *   tile / page / dock / grid
 *
 * 落点判定：
 *   - 拖的是书签，压在某枚书签的中心（重合）→ 建文件夹；
 *   - 拖的是书签，压在某枚书签的上下半格 → 插到它前 / 后；
 *   - 拖到文件夹上 → 装进那个文件夹；
 *   - 拖到右侧页签 → 挪到那一页；
 *   - 拖到底栏 → 加入底栏（复制一张，只收书签）；
 *   - 拖到网格空白 → 排到当前页末尾。
 *
 * 松手后浏览器还会补一个 click，用 consumeClick() 吃一次，免得刚拖完就把书签点开。
 */
import { reactive } from 'vue'

const THRESHOLD = 6

// 压到多大范围内才算「重合」。中心这块留空越多，越多边缘算插入。
const CORE = 0.24

export const drag = reactive({
  active: false,
  item: null,
  zone: 'grid',
  x: 0,
  y: 0,
  target: null,
})

let pending = null
let startX = 0
let startY = 0
let swallow = false
let onDrop = () => {}
let holdTimer = 0, onHold = () => {}
export function setTouchHoldHandler(fn) { onHold = fn }

/** 落库的动作由 store 提供，这里只管判定与调度。 */
export function setDropHandler(fn) {
  if (typeof fn === 'function') {
    onDrop = fn
  }
}

export function dragStart(item, zone, event) {
  if (!item || event.button !== 0 || drag.active) {
    return
  }

  pending = { item, zone, touch: event.pointerType === 'touch' }
  if (pending.touch) holdTimer = setTimeout(() => { if (!pending) return; const held = pending; stop(); swallow = true; onHold(held.item, held.zone, event.clientX, event.clientY); setTimeout(() => { swallow = false }, 400) }, 550)
  startX = event.clientX
  startY = event.clientY

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
}

function activate() {
  drag.active = true
  drag.item = pending.item
  drag.zone = pending.zone
  drag.target = null
  document.body.classList.add('ut-dragging')
}

function onMove(event) {
  if (!pending) {
    return
  }

  if (pending.touch) { if (Math.hypot(event.clientX - startX, event.clientY - startY) >= THRESHOLD) stop(); return }

  if (!drag.active) {
    if (Math.hypot(event.clientX - startX, event.clientY - startY) < THRESHOLD) {
      return
    }
    activate()
  }

  drag.x = event.clientX
  drag.y = event.clientY
  drag.target = hitTest(event.clientX, event.clientY)
}

function onUp() {
  const active = drag.active
  const item = drag.item
  const target = drag.target

  stop()

  if (!active) {
    return
  }

  swallow = true
  // click 紧跟 pointerup 派发，标志位管那一下；再兜一个保险。
  setTimeout(() => {
    swallow = false
  }, 300)

  if (item && target) {
    onDrop(item, target)
  }
}

function onCancel() {
  stop()
}

function stop() {
  clearTimeout(holdTimer)
  pending = null
  drag.active = false
  drag.item = null
  drag.target = null
  document.body.classList.remove('ut-dragging')
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onCancel)
}

/**
 * 拖完那一下的 click 要吃掉。组件在 click 里先问一句，true 表示这次的点击不作数。
 */
export function consumeClick() {
  if (!swallow) {
    return false
  }

  swallow = false

  return true
}

/**
 * 自由布局下，指针落在第几格。k = y × 列数 + x，后端按这个序号做「顺移」。
 *
 * 列数直接从计算样式里数 —— grid-template-columns 会被算成 px 列表，
 * 数几个就是几列，不用另开一套变量传进来。
 */
function slotAt(x, y) {
  const under = document.elementFromPoint(x, y)
  const gridEl = under && under.closest ? under.closest('.grid[data-layout="free"]') : null

  if (!gridEl) {
    return null
  }

  const rect = gridEl.getBoundingClientRect()
  const cs = gridEl.ownerDocument.defaultView.getComputedStyle(gridEl)
  const cols = (cs.gridTemplateColumns || '').split(' ').filter(Boolean).length || 1
  const icon = parseFloat(cs.getPropertyValue('--ut-icon-size')) || 81
  const cw = icon + (parseFloat(cs.columnGap) || 0)
  const ch = icon + (parseFloat(cs.rowGap) || 0)

  if (cw <= 0 || ch <= 0) {
    return null
  }

  const gx = Math.max(0, Math.min(cols - 1, Math.floor((x - rect.left) / cw)))
  const gy = Math.max(0, Math.floor((y - rect.top) / ch))

  return { cols, k: gy * cols + gx }
}

function hitTest(x, y) {
  const under = document.elementFromPoint(x, y)
  const node = under && under.closest ? under.closest('[data-drop-kind]') : null

  if (!node) {
    return null
  }

  const kind = node.dataset.dropKind
  const item = drag.item

  if (kind === 'dock') {
    return { kind: 'dock' }
  }

  if (kind === 'page') {
    return { kind: 'page', pageId: Number(node.dataset.pageId) || 0 }
  }

  const pageId = Number(node.dataset.pageId) || 0
  const slot = slotAt(x, y)

  // 自由布局：落在网格空白处，就是「落在第 k 格」。
  if (kind === 'grid') {
    return slot ? { kind: 'grid', pageId, k: slot.k } : { kind: 'grid', pageId }
  }

  if (kind !== 'tile') {
    return null
  }

  const id = Number(node.dataset.itemId)
  if (!item || id === Number(item.id)) {
    return null
  }

  const rect = node.getBoundingClientRect()
  const tileKind = node.dataset.itemKind

  // 文件夹：拖一枚书签过来就是装进去。
  if (tileKind === 'folder' && item.kind === 'bookmark') {
    return { kind: 'folder', id, pageId }
  }

  const centered =
    x > rect.left + rect.width * CORE &&
    x < rect.right - rect.width * CORE &&
    y > rect.top + rect.height * CORE &&
    y < rect.bottom - rect.height * CORE

  // 自由布局：压在某枚磁贴上时，看指针偏哪一边决定插它前面还是后面，
  // 最终都化成「第几格」，跟网格空白处走同一条路。
  if (slot) {
    if (centered && item.kind === 'bookmark' && tileKind !== 'folder') {
      return { kind: 'tile', id, pageId, mode: 'merge' }
    }

    const rx = (x - rect.left) / (rect.width || 1)
    const ry = (y - rect.top) / (rect.height || 1)
    let at = slot.k

    if (Math.abs(rx - 0.5) > Math.abs(ry - 0.5)) {
      if (rx > 0.5) {
        at += 1
      }
    } else if (ry > 0.5) {
      at += slot.cols
    }

    return { kind: 'grid', pageId, k: at }
  }

  // 紧凑：上半插前面、下半插后面；中心建文件夹。
  if (tileKind === 'folder' || item.kind === 'folder') {
    return { kind: 'tile', id, pageId, mode: side(y, rect) }
  }

  if (centered) {
    return { kind: 'tile', id, pageId, mode: 'merge' }
  }

  return { kind: 'tile', id, pageId, mode: side(y, rect) }
}

function side(y, rect) {
  return y < rect.top + rect.height / 2 ? 'before' : 'after'
}
