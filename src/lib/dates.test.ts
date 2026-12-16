import { describe, it, expect } from 'vitest'
import { toLocalDate, fromLocal, addDays, weekStart, isoWeek, monthGrid, formatTR, formatLongTR, minutesOf, timeOf } from './dates'

describe('dates', () => {
  it('toLocalDate uses local time', () => {
    expect(toLocalDate(new Date(2026, 11, 16, 23, 59))).toBe('2026-12-16')
  })
  it('fromLocal builds local date', () => {
    const d = fromLocal('2026-12-16', '08:30')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 16, 8, 30])
    expect(fromLocal('2026-12-16').getHours()).toBe(0)
  })
  it('addDays', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('weekStart is Monday', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(weekStart('2026-12-14')).toBe('2026-12-14')
  })
  it('isoWeek', () => {
    expect(isoWeek('2026-12-16')).toBe(51)
  })
  it('monthGrid', () => {
    const g = monthGrid(2026, 11)
    expect(g[0][0]).toBe('2026-11-30')
    expect(g.every((r) => r.length === 7)).toBe(true)
    expect(g.flat()).toContain('2026-12-31')
    expect(monthGrid(2027, 1)).toHaveLength(5)
    expect(monthGrid(2026, 7)).toHaveLength(6)
  })
  it('formats', () => {
    expect(formatTR('2026-12-16')).toBe('16.12.2026')
    expect(formatLongTR('2026-12-16')).toBe('Çarşamba 16 Aralık 2026')
  })
  it('minutes/time', () => {
    expect(minutesOf('09:05')).toBe(545)
    expect(timeOf(545)).toBe('09:05')
  })
})
