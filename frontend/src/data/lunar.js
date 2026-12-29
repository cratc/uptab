/**
 * 农历。
 *
 * 用浏览器自带的 Intl 中国农历日历（`zh-CN-u-ca-chinese`），不自己搬那套
 * 1900-2100 的月相数据表 —— 少一百多行常量，也不怕算错。
 *
 * 只有一处要自己动手：Intl 给的「日」是阿拉伯数字（`九月5`），中文习惯是
 * 「初五」「十三」「廿三」。月份名（含「闰X月」）直接用它给的。
 *
 * 不支持的浏览器（或非中文 ICU）会 resolve 成公历，这里检测出来直接返回空串，
 * 时钟上就不显示农历，不显示错的。
 */

const DAY_CN = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

let formatter = null
let broken = false

function getFormatter() {
  if (broken) {
    return null
  }

  if (formatter) {
    return formatter
  }

  try {
    const f = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' })

    // 环境不支持时会静默退回公历，得拦下来
    if (f.resolvedOptions().calendar !== 'chinese') {
      broken = true

      return null
    }

    formatter = f
  } catch (err) {
    broken = true

    return null
  }

  return formatter
}

/** 「九月十三」这种。算不出来给空串。 */
export function lunarText(date) {
  const f = getFormatter()

  if (!f) {
    return ''
  }

  try {
    const parts = f.formatToParts(date)
    const pick = (type) => (parts.find((one) => one.type === type) || {}).value || ''
    const month = pick('month')
    const day = DAY_CN[Number(pick('day'))] || ''

    return month && day ? month + day : ''
  } catch (err) {
    return ''
  }
}
