/**
 * 摸鱼倒计时的算法。
 *
 * 全部在本机算，不请求任何接口：
 *   - 上班 / 下班时间按「今天」的两个 HH:mm 取；
 *   - 跨零点的夜班（比如 22:00 → 06:00）当成「下班在次日」，不报负数；
 *   - 今天到手多少钱 = 月薪 ÷ 当月工作日 × 已工作比例。
 *
 * 工作日按「周一到周五」算，不查法定节假日（那要一张年度表，且每年都变）。
 */

/** 'HH:mm' 或 'HH:mm:ss' 解析成当天的分钟数。解析不了给 null。 */
export function parseClock(raw) {
  if (!raw) {
    return null
  }

  const m = /^(\d{1,2}):(\d{2})/.exec(String(raw).trim())

  if (!m) {
    return null
  }

  const hour = Number(m[1])
  const minute = Number(m[2])

  if (hour > 23 || minute > 59) {
    return null
  }

  return hour * 60 + minute
}

/** 某天的第几分钟。秒也折进去，让进度条走得顺。 */
export function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
}

/**
 * 今天这一班的时间轴。
 *
 * 白天班和夜班共用一条轴：轴从「上班时刻」起算，长度是 span。
 * 白天班 end 不会超过 1440；夜班的 end 落在次日。
 *
 * 夜班的三种时刻要分清，这是这里唯一容易写错的地方（拿 22:00→06:00 举例）：
 *   - 23:00（>= 上班）：本班刚开始，直接算 elapsed；
 *   - 02:00（< 下班，已过零点）：还在上昨天 22:00 那班，把「现在」推到次日轴；
 *   - 15:00（在下班~上班之间的空档）：本班早就结束了，等的是今晚那班，
 *     算 'before'，left 报「距上班还有多久」。
 *   早先的写法把空档也推到了次日轴，于是 15:00 被算成「已下班」，是错的。
 *
 * @returns {{start:number,end:number,now:number,span:number,elapsed:number,left:number,progress:number,state:string}|null}
 *   start/end/now 都是「分钟数」，end 可能超过 1440（夜班）；
 *   state: 'before' 还没上班、'working' 上班中、'after' 已下班；
 *   state 为 'before' 时 left 是「距上班还有多久」，其余为「距下班还有多久」。
 */
export function shift(clockIn, clockOut, now = new Date()) {
  const a = parseClock(clockIn)
  const b = parseClock(clockOut)

  if (a === null || b === null || a === b) {
    return null
  }

  const nowMin = minutesOfDay(now)
  const isNight = b <= a
  // 下班早于上班 = 夜班，下班落在次日
  const end = isNight ? b + 1440 : b
  const span = end - a
  // 用 <= 而不是 <：夜班下班那一整分钟（06:00）属于「刚下班」，不是「还没上班」。
  // 用严格小于会把这一分钟漏到空档里，状态就从 after 变成 before。
  const at = isNight && nowMin <= b ? nowMin + 1440 : nowMin

  const elapsedRaw = at - a
  const elapsed = Math.min(Math.max(elapsedRaw, 0), span)
  const state = elapsedRaw < 0 ? 'before' : elapsedRaw >= span ? 'after' : 'working'

  // 还没上班时，有意义的是「离上班还有多久」，不是「离下班还有多久」
  const left = state === 'before' ? a - nowMin : Math.max(span - elapsed, 0)

  return {
    start: a,
    end,
    now: at,
    span,
    elapsed,
    left,
    progress: span ? elapsed / span : 0,
    state,
  }
}

/** 把分钟数写成 3 小时 20 分 / 5 分 12 秒。 */
export function humanize(minutes, withSeconds = false) {
  const total = Math.max(Math.round(minutes * 60), 0)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60

  if (h > 0) {
    return `${h} 小时 ${m} 分`
  }

  if (m > 0) {
    return withSeconds ? `${m} 分 ${s} 秒` : `${m} 分`
  }

  return `${s} 秒`
}

export const hhmm = (minutes) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440

  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** 当月的工作日数量（周一~周五）。用来摊月薪。 */
export function workdaysInMonth(date = new Date()) {
  const year = date.getFullYear()
  const month = date.getMonth()
  const last = new Date(year, month + 1, 0).getDate()
  let count = 0

  for (let day = 1; day <= last; day += 1) {
    const week = new Date(year, month, day).getDay()

    if (week !== 0 && week !== 6) {
      count += 1
    }
  }

  return count
}

/**
 * 今天已经「摸」到多少钱。
 *
 * 月薪 ÷ 当月工作日 = 日薪；日薪 × 已工作比例 = 今日已入账。
 * 没填月薪就返回 null，磁贴不显示这一项。
 *
 * now 要跟着 shift 用同一个时刻传进来：跨零点时两者若各自取 new Date()，
 * 就会出现「进度按昨天、日薪按本月」的错配。
 */
export function earned(salary, progress, now = new Date()) {
  const month = Number(salary)

  if (!Number.isFinite(month) || month <= 0) {
    return null
  }

  const days = workdaysInMonth(now)

  if (!days) {
    return null
  }

  return (month / days) * Math.min(Math.max(progress, 0), 1)
}

export const money = (value) =>
  Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
