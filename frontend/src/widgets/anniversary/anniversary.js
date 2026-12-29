/**
 * 纪念日的日期计算。
 *
 * 「每逢周年」的两种口径不一样，这里分开算：
 *   - countup（正数第 N 天）：从起始日到今天过了多少天，起始当天算第 1 天；
 *   - 周年（第 N 周年）：到下一个周年日还有多少天，当天算「就是今天」。
 *
 * 只算公历。农历纪念日要一整张历法表，这里不假装支持 —— 用户填公历日期即可。
 */

/** 今天零点。比较只到「天」，时间部分一律归零。 */
export function today(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
}

/** 'YYYY-MM-DD' 或 'YYYY-MM-DDTHH:mm' 解析成零点日期。解析不了给 null。 */
export function parseDay(raw) {
  if (!raw) {
    return null
  }

  const at = new Date(String(raw).replace(' ', 'T'))

  if (Number.isNaN(at.getTime())) {
    return null
  }

  return new Date(at.getFullYear(), at.getMonth(), at.getDate(), 0, 0, 0, 0)
}

export const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / 86400000)

/** 正数第几天：起始当天算第 1 天，所以 +1。 */
export function countUpDays(start, now = new Date()) {
  return daysBetween(parseDay(start), today(now)) + 1
}

/**
 * 下一个周年日。2 月 29 日出生的人在没有 29 日的年份落到 3 月 1 日，
 * 不往前挪到 28 日 —— 少过一天比多过一天更难解释。
 */
export function nextAnniversary(start, now = new Date()) {
  const base = parseDay(start)

  if (!base) {
    return null
  }

  const nowDay = today(now)
  const month = base.getMonth()
  const day = base.getDate()

  const make = (year) => {
    const at = new Date(year, month, day, 0, 0, 0, 0)

    // 2/29 在某些年份会被 JS 顺延到 3/1，那正是想要的；但 1/31 + 不存在时不会发生（月份不变）
    return at
  }

  let at = make(nowDay.getFullYear())

  if (at.getTime() < nowDay.getTime()) {
    at = make(nowDay.getFullYear() + 1)
  }

  return at
}

/** 到下一个周年还有几天。当天是 0。 */
export function daysToAnniversary(start, now = new Date()) {
  const at = nextAnniversary(start, now)

  return at ? daysBetween(today(now), at) : null
}

/** 第几周年：起始当天算第 0 周年，第二年同月同日是第 1 周年。 */
export function anniversaryYears(start, now = new Date()) {
  const base = parseDay(start)
  const nowDay = today(now)

  if (!base || nowDay.getTime() < base.getTime()) {
    return null
  }

  let years = nowDay.getFullYear() - base.getFullYear()
  const at = new Date(base.getFullYear() + years, base.getMonth(), base.getDate(), 0, 0, 0, 0)

  if (at.getTime() > nowDay.getTime()) {
    years -= 1
  }

  return years
}

/** 从一组「天 / 月 / 日」里挑最近的一个（用于多节日同排）。 */
export function nearestOf(list, now = new Date()) {
  const nowDay = today(now)

  return (list || [])
    .map((one) => ({ one, at: parseDay(one.date) }))
    .filter((row) => row.at && row.at.getTime() >= nowDay.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0] || null
}
