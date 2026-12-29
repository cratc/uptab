import { it, expect } from 'vitest'
it('calendar transitions cover leap days, month and year boundaries without parsing date strings as UTC', async () => {
  const {monthCells, dateKey, holidayStatus} = await import('../src/widgets/calendar/calendar.js')
  expect(monthCells(2028,1).filter(c=>c.current)).toHaveLength(29)
  expect(monthCells(2026,11).some(c=>c.key==='2027-01-01')).toBe(true)
  expect(dateKey(new Date(2026,9,30,12))).toBe('2026-10-30')
  expect(holidayStatus(2099)).toContain('未收录')
})
