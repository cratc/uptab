/**
 * 搜索引擎名单。
 *
 * 内置三个（百度 / Google / Bing）的名称与地址写死在代码里，不落库 ——
 * 以后改地址不用洗数据。用户能做的两件事各自存一份：
 * - 停用哪个内置 → settings.search_disabled（JSON 字符串，id 数组）
 * - 自己加的引擎 → settings.search_engines（JSON 字符串，对象数组）
 *
 * 地址用 %s 当搜索词占位符，例如 https://www.bing.com/search?q=%s
 */
export const BUILTIN_ENGINES = [
  { id: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd=%s', color: '#2932e1' },
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', color: '#4285f4' },
  { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', color: '#0f7f74' },
]

/** 从可能是 JSON 字符串 / 数组的值里读出数组，读不出来就给空的。 */
export function readJsonList(raw) {
  if (Array.isArray(raw)) {
    return raw
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    return []
  }

  try {
    const parsed = JSON.parse(raw)

    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    return []
  }
}

/** 用户自定义的引擎。脏数据（缺字段的）直接丢掉。 */
export function customEngines(settings) {
  return readJsonList(settings && settings.search_engines)
    .filter((one) => one && one.id && one.name && one.url)
    .map((one) => ({
      id: String(one.id),
      name: String(one.name),
      url: String(one.url),
      color: one.color ? String(one.color) : '',
      enabled: one.enabled !== false,
      custom: true,
    }))
}

/** 只留要落库的字段，别把 custom 这种运行时标记写进去。 */
export function plainCustom(engine) {
  return {
    id: engine.id,
    name: engine.name,
    url: engine.url,
    color: engine.color || '',
    enabled: engine.enabled !== false,
  }
}

/** 被停用的内置引擎 id。 */
export function disabledBuiltinIds(settings) {
  return new Set(readJsonList(settings && settings.search_disabled).map(String))
}

/** 整份名单，内置在前、自定义在后，每项带 enabled。设置页用。 */
export function allEngines(settings) {
  const off = disabledBuiltinIds(settings)

  const builtin = BUILTIN_ENGINES.map((one) => ({ ...one, enabled: !off.has(one.id), custom: false }))

  return builtin.concat(customEngines(settings))
}

/** 只留启用的。搜索框的下拉与默认选中都用这个。 */
export function enabledEngines(settings) {
  return allEngines(settings).filter((one) => one.enabled)
}

/** 拼最终地址：%s 换成编码后的搜索词；没写 %s 就当成前缀接在后面。 */
export function buildSearchUrl(engine, keyword) {
  if (!engine || !engine.url) {
    return ''
  }

  const q = encodeURIComponent(keyword)

  return engine.url.includes('%s') ? engine.url.replace('%s', q) : engine.url + q
}
