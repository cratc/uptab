import { it, expect } from 'vitest'

const { shift, parseClock, humanize, hhmm, earned, workdaysInMonth, minutesOfDay } = await import(
  '../src/widgets/moyu/moyu.js'
)

it('时间解析：正常、边界、坏值', () => {
  expect(parseClock('09:00')).toBe(540)
  expect(parseClock('18:30')).toBe(1110)
  expect(parseClock('0:05')).toBe(5)
  expect(parseClock('23:59')).toBe(1439)
  expect(parseClock('24:00')).toBeNull() // 小时越界
  expect(parseClock('12:60')).toBeNull() // 分钟越界
  expect(parseClock('')).toBeNull()
  expect(parseClock('九点')).toBeNull()
})

it('白天班：上班中、未上班、已下班三态', () => {
  const at = (h, m = 0) => new Date(2026, 2, 16, h, m) // 周一

  expect(shift('09:00', '18:00', at(8, 30)).state).toBe('before')
  expect(shift('09:00', '18:00', at(12)).state).toBe('working')
  expect(shift('09:00', '18:00', at(18)).state).toBe('after')
  expect(shift('09:00', '18:00', at(23)).state).toBe('after')
})

it('白天班：剩余时间与进度', () => {
  const at = new Date(2026, 2, 16, 12, 0) // 正好一半
  const s = shift('09:00', '18:00', at)

  expect(s.span).toBe(540) // 9 小时
  expect(s.elapsed).toBe(180)
  expect(s.left).toBe(360) // 6 小时
  expect(s.progress).toBeCloseTo(1 / 3, 5)
})

it('夜班：下班早于上班按次日算，不报负数', () => {
  const night = (h) => new Date(2026, 2, 16, h)

  expect(shift('22:00', '06:00', night(23)).state).toBe('working')
  // 凌晨 2 点仍在同一班里
  const s = shift('22:00', '06:00', night(2))
  expect(s.state).toBe('working')
  expect(s.span).toBe(480) // 8 小时
  expect(s.left).toBeGreaterThan(0)
  expect(s.left).toBe(240) // 02:00 → 06:00
})

it('夜班：下班到上班之间的空档算「还没上班」，不是「已下班」', () => {
  const night = (h) => new Date(2026, 2, 16, h)

  // 15:00 距晚上 22:00 上班还有 7 小时 —— 这是回归用例：
  // 早先的写法把空档也推到次日轴，会误报成 after。
  const s = shift('22:00', '06:00', night(15))

  expect(s.state).toBe('before')
  expect(s.left).toBe(420) // 7 小时
  expect(s.elapsed).toBe(0)
  expect(s.progress).toBe(0)

  // 清晨 06:00 已下班，当晚才再上班
  expect(shift('22:00', '06:00', night(6)).state).toBe('after')
  expect(shift('22:00', '06:00', night(21, 59)).state).toBe('before')
})

it('还没上班时 left 报「距上班多久」', () => {
  const s = shift('09:00', '18:00', new Date(2026, 2, 16, 8, 0))

  expect(s.state).toBe('before')
  expect(s.left).toBe(60)
  expect(s.elapsed).toBe(0)
})

it('上班下班时间相同视为无效，不除零', () => {
  expect(shift('09:00', '09:00', new Date(2026, 2, 16, 12))).toBeNull()
  expect(shift('', '', new Date())).toBeNull()
  expect(shift('9:00', '坏', new Date())).toBeNull()
})

it('已工作比例封顶，不越界', () => {
  const s = shift('09:00', '18:00', new Date(2026, 2, 16, 23, 59))

  expect(s.state).toBe('after')
  expect(s.progress).toBe(1)
  expect(s.left).toBe(0)
})

it('时长文案', () => {
  expect(humanize(200)).toBe('3 小时 20 分')
  expect(humanize(45)).toBe('45 分')
  expect(humanize(0.5)).toBe('30 秒')
  expect(humanize(-5)).toBe('0 秒') // 负数不显示负时长
})

it('HH:mm 归一化', () => {
  expect(hhmm(540)).toBe('09:00')
  expect(hhmm(0)).toBe('00:00')
  expect(hhmm(1440)).toBe('00:00') // 绕回
  expect(hhmm(1500)).toBe('01:00')
})

it('当月工作日数与月薪折算', () => {
  const march = new Date(2026, 2, 16)

  // 2026 年 3 月有 22 个工作日（周一到周五）
  expect(workdaysInMonth(march)).toBe(22)

  // 22 天、日薪 1000，做了三分之一
  const third = earned(22000, 1 / 3, march)
  expect(third).toBeCloseTo(22000 / 22 / 3, 5)

  expect(earned(22000, 1, march)).toBeCloseTo(1000, 5) // 全勤就是一天日薪
  expect(earned(22000, 0, march)).toBe(0)
  expect(earned('', 0.5, march)).toBeNull() // 没填月薪
  expect(earned(0, 0.5, march)).toBeNull()
  expect(earned(-100, 0.5, march)).toBeNull()
  expect(earned('abc', 0.5, march)).toBeNull()
})

it('日薪跟着传入的月份走，不隐式取当天', () => {
  // 2026 年 3 月 22 个工作日、4 月 22 个，但取月份必须用传进来的那个
  expect(workdaysInMonth(new Date(2026, 3, 1))).toBe(22)
  expect(workdaysInMonth(new Date(2026, 1, 1))).toBe(20) // 2026 年 2 月
})

it('分钟折算含秒', () => {
  expect(minutesOfDay(new Date(2026, 0, 1, 0, 0, 0))).toBe(0)
  expect(minutesOfDay(new Date(2026, 0, 1, 1, 30, 0))).toBe(90)
})
