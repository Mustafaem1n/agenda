import { describe, expect, it } from 'vitest'
import type { Habit } from '../db/types'
import { addDays } from './dates'
import { last14, streak } from './habits'

const today = '2026-12-16' // Çarşamba
const habit = (doneDates: string[], target: Habit['target'] = { type: 'daily' }): Habit => ({
  id: 'h', name: 'x', emoji: '✓', target, doneDates, createdAt: 0, updatedAt: 0,
})
const back = (n: number) => Array.from({ length: n }, (_, i) => addDays(today, -i))

describe('streak', () => {
  it('günlük: bugün ve önceki 5 gün → 6', () => {
    expect(streak(habit(back(6)), today)).toBe(6)
  })
  it('bugün yapılmadıysa dünden sayar', () => {
    expect(streak(habit(back(7).slice(1)), today)).toBe(6)
  })
  it('boşluk seriyi keser', () => {
    expect(streak(habit([today, addDays(today, -2)]), today)).toBe(1)
    expect(streak(habit([]), today)).toBe(0)
  })
  it('haftalık: hedefe ulaşılan ardışık hafta', () => {
    // bu hafta Pzt 14 Ara; önceki haftalar 7 Ara, 30 Kas
    const done = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-11-30', '2026-12-01', '2026-12-02']
    expect(streak(habit(done, { type: 'weekly', days: 3 }), today)).toBe(2)
    expect(streak(habit([...done, '2026-12-14', '2026-12-15', '2026-12-16'], { type: 'weekly', days: 3 }), today)).toBe(3)
  })
  it('haftalık: hedefe ulaşılmamış önceki hafta seriyi keser', () => {
    const done = ['2026-12-07', '2026-12-08', '2026-11-30', '2026-12-01', '2026-12-02']
    expect(streak(habit(done, { type: 'weekly', days: 3 }), today)).toBe(0)
  })
})

describe('last14', () => {
  it('14 eleman, sonuncusu bugün', () => {
    const r = last14(habit([today]), today)
    expect(r).toHaveLength(14)
    expect(r[13]).toEqual({ date: today, done: true })
    expect(r[0]).toEqual({ date: addDays(today, -13), done: false })
  })
})

describe('streak koruması', () => {
  it('haftalık days=0 sonsuz döngüye girmez', () => {
    expect(streak(habit([], { type: 'weekly', days: 0 }), today)).toBe(0)
  })
})
