import { describe, it, expect } from 'vitest'
import type { Task, Recurrence } from '../db/types'
import {
  occurrences,
  isOccurrenceDone,
  overdueTasks,
  completeOccurrence,
  splitSeries,
  detachOccurrence,
  visibleOccurrences,
  shiftSeries,
  moveFollowing,
  deleteScopePatch,
} from './recurrence'

function mk(date: string | undefined, recurrence?: Recurrence, extra: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Spor',
    date,
    tagIds: [],
    recurrence,
    reminders: [],
    subtasks: [],
    note: '',
    completions: [],
    skipped: [],
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  }
}
const daily: Recurrence = { freq: 'daily', end: { type: 'never' } }

describe('occurrences', () => {
  it('non-recurring', () => {
    const t = mk('2026-12-05')
    expect(occurrences(t, '2026-12-01', '2026-12-31')).toEqual(['2026-12-05'])
    expect(occurrences(t, '2026-12-06', '2026-12-31')).toEqual([])
    expect(occurrences(mk(undefined), '2026-12-01', '2026-12-31')).toEqual([])
  })
  it('weekly Tuesday', () => {
    const t = mk('2026-12-01', { freq: 'weekly', byWeekday: [2], end: { type: 'never' } })
    expect(occurrences(t, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29',
    ])
  })
  it('weekly defaults to weekday of date', () => {
    const t = mk('2026-12-01', { freq: 'weekly', end: { type: 'never' } })
    expect(occurrences(t, '2026-12-02', '2026-12-16')).toEqual(['2026-12-08', '2026-12-15'])
  })
  it('count counts from series start', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'count', count: 3 } })
    expect(occurrences(t, '2026-12-01', '2026-12-31')).toHaveLength(3)
    expect(occurrences(t, '2026-12-03', '2026-12-31')).toEqual(['2026-12-03'])
  })
  it('until', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'until', date: '2026-12-10' } })
    const r = occurrences(t, '2026-12-01', '2026-12-31')
    expect(r[r.length - 1]).toBe('2026-12-10')
    expect(r).toHaveLength(10)
  })
  it('monthly 31 clamps', () => {
    const t = mk('2027-01-31', { freq: 'monthly', byMonthDay: 31, end: { type: 'never' } })
    expect(occurrences(t, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30',
    ])
  })
  it('yearly Feb 29', () => {
    const t = mk('2028-02-29', { freq: 'yearly', end: { type: 'never' } })
    expect(occurrences(t, '2028-01-01', '2029-12-31')).toEqual(['2028-02-29', '2029-02-28'])
  })
})

describe('overdue', () => {
  const today = '2026-12-16'
  it('recurring groups into one row', () => {
    const t = mk('2026-12-13', daily)
    expect(overdueTasks([t], today)).toEqual([{ task: t, latest: '2026-12-15', missedCount: 3 }])
  })
  it('non-recurring yesterday / today', () => {
    const y = mk('2026-12-15')
    const td = mk('2026-12-16', undefined, { id: 't2' })
    const done = mk('2026-12-10', undefined, { id: 't3', completedAt: 5 })
    const res = overdueTasks([y, td, done], today)
    expect(res).toEqual([{ task: y, latest: '2026-12-15', missedCount: 1 }])
  })
  it('completeOccurrence marks older skipped', () => {
    const t = mk('2026-12-13', daily)
    const patch = completeOccurrence(t, '2026-12-15', today, 123)
    expect(patch.completions).toEqual(['2026-12-15'])
    expect(patch.skipped).toEqual(['2026-12-13', '2026-12-14'])
    const after = { ...t, ...patch }
    expect(isOccurrenceDone(after, '2026-12-15')).toBe(true)
    expect(overdueTasks([after], today)).toEqual([])
  })
  it('completeOccurrence non-recurring', () => {
    const patch = completeOccurrence(mk('2026-12-15'), '2026-12-15', today, 777)
    expect(patch.completedAt).toBe(777)
  })
})

describe('split / detach', () => {
  it('splitSeries', () => {
    const t = mk('2026-12-01', daily, { completions: ['2026-12-02', '2026-12-23'] })
    const { original, next } = splitSeries(t, '2026-12-22')
    expect(original.recurrence!.end).toEqual({ type: 'until', date: '2026-12-21' })
    expect(next.date).toBe('2026-12-22')
    expect(next.completions).toEqual(['2026-12-23'])
  })
  it('splitSeries adjusts count', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'count', count: 10 } })
    const { next } = splitSeries(t, '2026-12-04')
    expect(next.recurrence!.end).toEqual({ type: 'count', count: 7 })
  })
  it('splitSeries monthly keeps implicit day', () => {
    const t = mk('2027-01-31', { freq: 'monthly', end: { type: 'never' } })
    const { next } = splitSeries(t, '2027-02-28')
    const nt = { ...mk(next.date, next.recurrence) }
    expect(occurrences(nt, '2027-02-01', '2027-03-31')).toEqual(['2027-02-28', '2027-03-31'])
  })
  it('splitSeries weekly keeps implicit weekday', () => {
    const t = mk('2026-12-01', { freq: 'weekly', end: { type: 'never' } })
    const { next } = splitSeries(t, '2026-12-08')
    expect(next.recurrence!.byWeekday).toEqual([2])
    const nt = mk(next.date, next.recurrence)
    expect(occurrences(nt, '2026-12-08', '2026-12-22')).toEqual(['2026-12-08', '2026-12-15', '2026-12-22'])
  })
  it('detachOccurrence', () => {
    const t = mk('2026-12-01', daily)
    const { original, single } = detachOccurrence(t, '2026-12-05')
    expect(original.skipped).toEqual(['2026-12-05'])
    expect(single.date).toBe('2026-12-05')
    expect(single.recurrence).toBeUndefined()
    expect(single.completions).toEqual([])
  })
})

describe('visibleOccurrences', () => {
  it('atlanmış (ayrılmış) örnekleri düşürür', () => {
    const t = mk('2026-12-01', daily, { skipped: ['2026-12-02'] })
    expect(visibleOccurrences(t, '2026-12-01', '2026-12-03')).toEqual(['2026-12-01', '2026-12-03'])
  })
  it('tekrarsız görev', () => {
    expect(visibleOccurrences(mk('2026-12-05'), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05'])
  })
})

describe('completeOccurrence bugün sınırı', () => {
  it('yarını tamamlamak bugünü atlamaz', () => {
    const t = mk('2026-12-13', daily)
    const patch = completeOccurrence(t, '2026-12-17', '2026-12-16', 1)
    expect(patch.completions).toEqual(['2026-12-17'])
    expect(patch.skipped).toEqual(['2026-12-13', '2026-12-14', '2026-12-15'])
  })
  it('gelecekteki örnekler atlanmaz', () => {
    const t = mk('2026-12-20', daily)
    expect(completeOccurrence(t, '2026-12-22', '2026-12-16', 1).skipped).toEqual([])
  })
})

describe('shiftSeries', () => {
  it('başlangıç, tamamlananlar, atlananlar ve UNTIL birlikte kayar', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'until', date: '2026-12-10' } }, { completions: ['2026-12-02'], skipped: ['2026-12-03'] })
    expect(shiftSeries(t, 2)).toEqual({
      date: '2026-12-03',
      completions: ['2026-12-04'],
      skipped: ['2026-12-05'],
      recurrence: { freq: 'daily', end: { type: 'until', date: '2026-12-12' } },
    })
  })
  it('haftalık günler ve aylık gün kayar', () => {
    const w = mk('2026-12-07', { freq: 'weekly', byWeekday: [1, 3], end: { type: 'never' } })
    expect(shiftSeries(w, 2).recurrence!.byWeekday).toEqual([3, 5])
    expect(shiftSeries(w, -1).recurrence!.byWeekday).toEqual([7, 2])
    const m = mk('2026-12-15', { freq: 'monthly', byMonthDay: 15, end: { type: 'never' } })
    expect(shiftSeries(m, 3).recurrence!.byMonthDay).toBe(18)
  })
})

describe('shiftSeries sıfır kayma', () => {
  it('kırpılmış ay sonu başlangıcında ayın günü değişmez', () => {
    const t = mk('2027-02-28', { freq: 'monthly', byMonthDay: 31, end: { type: 'never' } })
    expect(shiftSeries(t, 0).recurrence).toBeUndefined()
  })
})

describe('moveFollowing', () => {
  it('kesimden sonraki tamamlanan/atlananlar yeni seriye kayarak geçer', () => {
    const t = mk('2026-12-01', daily, { completions: ['2026-12-02', '2026-12-10', '2026-12-11'], skipped: ['2026-12-12'] })
    const r = moveFollowing(t, '2026-12-10', '2026-12-12')!
    expect(r.original.recurrence!.end).toEqual({ type: 'until', date: '2026-12-09' })
    expect(r.next.date).toBe('2026-12-12')
    expect(r.next.completions).toEqual(['2026-12-12', '2026-12-13'])
    expect(r.next.skipped).toEqual(['2026-12-14'])
  })
  it('öne taşımada eski seri yeni tarihten önce biter', () => {
    const t = mk('2026-12-01', { freq: 'weekly', byWeekday: [3], end: { type: 'never' } })
    const r = moveFollowing(t, '2026-12-16', '2026-12-14')!
    expect(r.original.recurrence!.end).toEqual({ type: 'until', date: '2026-12-13' })
    expect(r.next.date).toBe('2026-12-14')
    expect(r.next.recurrence!.byWeekday).toEqual([1])
  })
  it('ilk örnekte veya öncesinde kesim null döner (çağıran Hepsi uygular)', () => {
    const t = mk('2026-12-01', daily)
    expect(moveFollowing(t, '2026-12-01', '2026-12-03')).toBeNull()
    expect(moveFollowing(t, '2026-12-03', '2026-11-30')).toBeNull()
  })
  it('sayılı seride eski seri sayısı korunur', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'count', count: 10 } })
    const r = moveFollowing(t, '2026-12-04', '2026-12-06')!
    expect(r.original.recurrence!.end).toEqual({ type: 'count', count: 3 })
    expect(r.next.recurrence!.end).toEqual({ type: 'count', count: 7 })
  })
})

describe('splitSeries sayılı seri', () => {
  it('kesim seri bitiminden sonraysa eski seri uzamaz', () => {
    const t = mk('2026-12-01', { freq: 'daily', end: { type: 'count', count: 3 } })
    expect(splitSeries(t, '2026-12-10').original.recurrence!.end).toEqual({ type: 'count', count: 3 })
  })
})

describe('deleteScopePatch', () => {
  const t = mk('2026-12-01', daily, { skipped: ['2026-12-02'] })
  it('sadece bu: örnek atlanır', () => {
    expect(deleteScopePatch(t, '2026-12-05', 'one')).toEqual({ skipped: ['2026-12-02', '2026-12-05'] })
  })
  it('bundan sonrakiler: UNTIL bir gün öncesi', () => {
    expect(deleteScopePatch(t, '2026-12-05', 'following')).toEqual({ recurrence: { freq: 'daily', end: { type: 'until', date: '2026-12-04' } } })
  })
  it('ilk örnekten itibaren veya hepsi: görev silinir', () => {
    expect(deleteScopePatch(t, '2026-12-01', 'following')).toBe('delete')
    expect(deleteScopePatch(t, '2026-12-05', 'all')).toBe('delete')
  })
})
