import { describe, it, expect } from 'vitest'
import { holidaysOn, holidaysInRange } from './holidays'

describe('holidays', () => {
  it('fixed', () => {
    expect(holidaysOn('2027-01-01')[0].name).toBe('Yılbaşı')
    expect(holidaysOn('2026-10-28')[0].half).toBe(true)
  })
  it('religious', () => {
    expect(holidaysOn('2026-03-20').some((h) => h.name.includes('Ramazan Bayramı'))).toBe(true)
    expect(holidaysOn('2026-05-27').some((h) => h.name.includes('Kurban Bayramı'))).toBe(true)
    expect(holidaysOn('2026-05-26')[0].half).toBe(true)
  })
  it('empty day', () => {
    expect(holidaysOn('2026-12-16')).toEqual([])
  })
  it('range', () => {
    const m = holidaysInRange('2026-10-27', '2026-10-30')
    expect([...m.keys()]).toEqual(['2026-10-28', '2026-10-29'])
  })
})
