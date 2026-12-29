import { lunarText } from '../../data/lunar.js'
import holidays from '../../data/holidays/2026.json'
export const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
export function monthCells(year, month) {
  const first = new Date(year, month, 1, 12), start = (first.getDay()+6)%7
  return Array.from({length:42}, (_,i) => { const d = new Date(year,month,i-start+1,12), key=dateKey(d); return { key, day:d.getDate(), current:d.getMonth()===month, lunar:lunarText(d), holiday:holidays.days[key] || '', workday:holidays.workdays?.includes(key) || false } })
}
export const holidayStatus = (year) => year === holidays.year ? holidays.status : '该年官方休假安排未收录'
