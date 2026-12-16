import { describe, it, expect } from 'vitest'
import type { Task, Recurrence } from '../db/types'
import {
  occurrences,
  isOccurrenceDone,
  overdueTasks,
  completeOccurrence,
  splitSeries,
  detachOccurrence,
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
