/**
 * 组件登记处。
 *
 * 一个组件一个目录，目录里的 index.js 默认导出一份说明（类型、名字、能用哪几种尺寸、
 * 有哪些设置项、磁贴长什么样）。这里把它们收上来，谁要用谁问这里拿。
 *
 * 网格、右键菜单、市场都只认这份说明，不 import 任何具体组件，
 * 所以「加一个组件」= 往 widgets/ 里丢一个目录，别处一行不用改。
 */

const modules = import.meta.glob('./*/index.js', { eager: true })

const widgets = []

Object.keys(modules)
  .sort()
  .forEach((path) => {
    const mod = modules[path]
    const one = mod && (mod.default || null)

    if (one && one.type && one.component) {
      widgets.push(one)
    }
  })

widgets.sort((a, b) => (a.order || 0) - (b.order || 0) || a.label.localeCompare(b.label, 'zh'))

const map = new Map(widgets.map((one) => [one.type, one]))

export { widgets }

/** 磁贴对应的组件说明。认的是 payload.widget_type。 */
export function widgetOf(tile) {
  const type = (tile && tile.payload && tile.payload.widget_type) || ''

  return map.get(String(type)) || null
}

export function widgetByType(type) {
  return map.get(String(type || '')) || null
}

/** 组件的打开态窗口（目前只有笔记有），没有就返回 null。 */
export function widgetWindowOf(type) {
  const one = map.get(String(type || ''))

  return (one && one.window) || null
}

/** 这枚磁贴能用哪几种尺寸。没登记的组件退回磁贴的通用五档。 */
export function sizeOptionsOf(tile) {
  const one = widgetOf(tile)

  return (one && one.sizes && one.sizes.length ? one.sizes : null) || []
}

/** 组件设置项。 */
export function fieldsOf(tile) {
  const one = widgetOf(tile)

  return (one && one.fields) || []
}
