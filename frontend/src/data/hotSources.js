/**
 * 热榜来源的开关。
 *
 * 来源清单由管理员在后台维护（`uptab_hot_sources` 表），前端只读 GET /hot/sources，
 * 拿到的每项带一个 `default_on`（后台设的「默认显示」）。
 *
 * 前端能做的只有「开 / 关」，存成 settings.hot_override（JSON 对象 {slug: 0|1}）。
 * 只记用户**显式改过**的那几个 —— 没记的按后台的默认算。这样管理员新加一个源，
 * 不用挨个用户去配就自动生效；用户关掉过的，也不会因为后台改动被意外打开。
 */

/** 从可能是 JSON 字符串 / 对象的值里读出覆盖表。 */
export function readOverrides(settings) {
  const raw = settings && settings.hot_override

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    return {}
  }

  try {
    const parsed = JSON.parse(raw)

    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch (err) {
    return {}
  }
}

/** 一个源现在是开还是关。用户改过听用户的，没改过听后台的默认。 */
export function isSourceOn(source, overrides) {
  if (!source || !source.slug) {
    return false
  }

  const key = String(source.slug)

  if (Object.prototype.hasOwnProperty.call(overrides || {}, key)) {
    return Number(overrides[key]) !== 0
  }

  return source.default_on !== false
}

/** 只留开着的，顺序照后台排的来。 */
export function enabledSources(sources, overrides) {
  return (sources || []).filter((one) => isSourceOn(one, overrides))
}

/**
 * 写回一笔改动。改完跟后台默认一样了就把这笔删掉 ——
 * 别在库里堆一堆「和默认相同」的记录，那样以后管理员改默认就带不动这个用户了。
 */
export function withOverride(overrides, source, on) {
  const next = { ...(overrides || {}) }
  const key = String(source.slug)
  const isDefault = source.default_on !== false

  if (isDefault === !!on) {
    delete next[key]
  } else {
    next[key] = on ? 1 : 0
  }

  return next
}
