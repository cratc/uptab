/**
 * 自由布局的两个算法：铺位、顺移。
 *
 * 与后端 `Uptab_Nav_Store` 里的 `layout_free` / `push_layout` 是同一套口径 ——
 * 前端也算一遍，只是为了「不等服务端回话就能画对」；服务端算完会把权威结果盖回来。
 *
 * 为什么要有「槽位」这一层：
 *   紧凑模式永远是满格排列，自由模式允许中间空着。所以自由模式下磁贴占的
 *   「格坐标」本身就是稀疏的 —— 槽位表 = 全体磁贴原有坐标按从左到右、从上到下
 *   排出来的序列。换顺序时只换「谁占哪个槽」，洞照旧是洞，不会被挤掉。
 */

/** 磁贴的格坐标；没定位过（-1）当作「没有」。 */
function posOf(tile) {
  const x = Number(tile.pos_x)
  const y = Number(tile.pos_y)

  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 ? { x, y } : null
}

function sizeOf(tile) {
  return {
    w: Math.max(1, Number(tile.w) || 1),
    h: Math.max(1, Number(tile.h) || 1),
  }
}

/** 两块矩形是否相撞。 */
function hits(x, y, w, h, placed) {
  return placed.some(
    (one) => x < one.x + one.w && one.x < x + w && y < one.y + one.h && one.y < y + h
  )
}

/** 从 (sx, sy) 起，按从左到右、从上到下找第一块放得下 w×h 的空地。 */
function firstFree(sx, sy, w, h, placed, cols) {
  const startX = Math.max(0, Math.min(sx, Math.max(0, cols - w)))
  const startY = Math.max(0, sy)

  for (let y = startY; y < startY + 200; y++) {
    for (let x = y === startY ? startX : 0; x + w <= cols; x++) {
      if (!hits(x, y, w, h, placed)) {
        return { x, y }
      }
    }
  }

  return { x: 0, y: startY + placed.length }
}

/** row-major：先上后下，同一行先左后右。 */
function byXY(cols) {
  return (a, b) => a.y * cols + a.x - (b.y * cols + b.x)
}

/**
 * 按原顺序铺一遍位：有坐标、不越界、又不撞的留在原地，其余塞进第一块空地。
 *
 * @returns {Map<number, {x:number,y:number}>} id → 格坐标
 */
export function layoutFree(list, cols) {
  const width = Math.max(1, Number(cols) || 1)
  const placed = []
  const out = new Map()

  list.forEach((tile) => {
    const { w, h } = sizeOf(tile)
    const at = posOf(tile)

    const spot =
      !at || at.x + w > width || hits(at.x, at.y, w, h, placed)
        ? firstFree(at ? at.x : 0, at ? at.y : 0, w, h, placed, width)
        : at

    placed.push({ x: spot.x, y: spot.y, w, h })
    out.set(Number(tile.id), spot)
  })

  return out
}

/**
 * 把 movingId 插到第 k 格（k = y × 列数 + x）：它占目标位，
 * 其余依次「占上一个的旧槽位」—— 也就是拖完以后原来的图标后移一位。
 *
 * @returns {Map<number, {x:number,y:number}>} id → 新格坐标
 */
export function reorderFree(list, movingId, k, cols) {
  const width = Math.max(1, Number(cols) || 1)
  const base = layoutFree(list, width)

  const all = list.map((tile) => ({
    id: Number(tile.id),
    ...base.get(Number(tile.id)),
    ...sizeOf(tile),
  }))

  const slots = all
    .slice()
    .sort(byXY(width))
    .map((one) => ({ x: one.x, y: one.y }))

  const rest = all.filter((one) => one.id !== Number(movingId)).sort(byXY(width))
  const moving = all.find((one) => one.id === Number(movingId))

  if (!moving || !rest.length) {
    return base
  }

  let at = rest.length

  for (let i = 0; i < rest.length; i++) {
    if (rest[i].y * width + rest[i].x >= k) {
      at = i
      break
    }
  }

  rest.splice(at, 0, moving)

  const out = new Map()

  rest.forEach((one, i) => {
    if (slots[i]) {
      out.set(one.id, { x: slots[i].x, y: slots[i].y })
    }
  })

  return out
}
