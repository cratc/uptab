import { it, expect } from 'vitest'

const { countUpDays, daysToAnniversary, anniversaryYears, nextAnniversary, parseDay } = await import(
  '../src/widgets/anniversary/anniversary.js'
)

it('起始当天算第 1 天', () => {
  const base = '2026-01-01'

  expect(countUpDays(base, new Date(2026, 0, 1, 12))).toBe(1)
  expect(countUpDays(base, new Date(2026, 0, 2, 0))).toBe(2)
  // 只比到「天」，同一天的早晚一样
  expect(countUpDays(base, new Date(2026, 0, 1, 23, 59))).toBe(1)
})

it('跨月跨年按真实天数算', () => {
  expect(countUpDays('2026-01-01', new Date(2026, 1, 1))).toBe(32) // 1 月 31 天
  expect(countUpDays('2025-01-01', new Date(2026, 0, 1))).toBe(366) // 2025 非闰年
  expect(countUpDays('2024-01-01', new Date(2025, 0, 1))).toBe(367) // 2024 闰年
})

it('起始日在未来不算出负数', () => {
  expect(countUpDays('2027-06-01', new Date(2026, 5, 1))).toBeLessThan(1)
})

it('到下一个周年：当天是 0，过了今天就看明年', () => {
  const start = '2020-03-15'

  expect(daysToAnniversary(start, new Date(2026, 2, 15, 9))).toBe(0)
  // 3/16 时今年已经过了，下一个是 2027-03-15，间隔是 364 天
  expect(daysToAnniversary(start, new Date(2026, 2, 16))).toBe(364)
  expect(daysToAnniversary(start, new Date(2026, 2, 14))).toBe(1)
})

it('周年数与起始当日的关系', () => {
  expect(anniversaryYears('2020-03-15', new Date(2020, 2, 15))).toBe(0) // 起始当天第 0 周年
  expect(anniversaryYears('2020-03-15', new Date(2021, 2, 15))).toBe(1)
  expect(anniversaryYears('2020-03-15', new Date(2026, 2, 14))).toBe(5) // 差一天还没满 6
  expect(anniversaryYears('2026-06-01', new Date(2026, 5, 1))).toBe(0)
})

it('2 月 29 日在无 29 日的年份顺延，不往前挪到 28 日', () => {
  // 2026 非闰年，2/29 在 JS 里溢出成 3/1
  const at = nextAnniversary('2024-02-29', new Date(2026, 0, 1))

  expect(at.getMonth()).toBe(2) // 3 月
  expect(at.getDate()).toBe(1)
})

it('日期解析不了给 null，不抛异常', () => {
  expect(parseDay('')).toBeNull()
  expect(parseDay('不是日期')).toBeNull()
  expect(parseDay(null)).toBeNull()
  expect(daysToAnniversary('坏的', new Date())).toBeNull()
  expect(anniversaryYears(undefined, new Date())).toBeNull()
})

it('接受 datetime-local 那种带 T 的写法', () => {
  expect(parseDay('2026-01-01T08:30')).not.toBeNull()
  expect(countUpDays('2026-01-01T08:30', new Date(2026, 0, 3))).toBe(3)
})
