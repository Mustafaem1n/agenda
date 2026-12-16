import type { LocalDate, Recurrence, Task } from '../db/types'
import { addDays } from './dates'

export type Overdue = { task: Task; latest: LocalDate; missedCount: number }
type NewTask = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>

function parts(d: LocalDate): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number)
  return [y, m, day]
}
function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate()
}
function isoWeekday(d: LocalDate): number {
  const [y, m, day] = parts(d)
  const w = new Date(y, m - 1, day).getDay()
  return w === 0 ? 7 : w
}

function matches(rec: Recurrence, start: LocalDate, d: LocalDate): boolean {
  const [y, m, day] = parts(d)
  const [, sm, sd] = parts(start)
  switch (rec.freq) {
    case 'daily':
      return true
    case 'weekly': {
      const days = rec.byWeekday?.length ? rec.byWeekday : [isoWeekday(start)]
      return days.includes(isoWeekday(d))
    }
    case 'monthly':
      return day === Math.min(rec.byMonthDay ?? sd, daysInMonth(y, m))
    case 'yearly':
      return m === sm && day === Math.min(sd, daysInMonth(y, m))
  }
}

/** Series occurrences from series start up to `to` (closed), honoring end rule. */
function series(task: Task, to: LocalDate): LocalDate[] {
  const rec = task.recurrence
  const start = task.date
  if (!rec || !start) return []
  let limit = to
  if (rec.end.type === 'until' && rec.end.date < limit) limit = rec.end.date
  const max = rec.end.type === 'count' ? rec.end.count : Infinity
  const out: LocalDate[] = []
  for (let d = start; d <= limit && out.length < max; d = addDays(d, 1)) {
    if (d === start || matches(rec, start, d)) out.push(d)
  }
  return out
}

export function occurrences(task: Task, from: LocalDate, to: LocalDate): LocalDate[] {
  if (!task.date) return []
  if (!task.recurrence) return task.date >= from && task.date <= to ? [task.date] : []
  return series(task, to).filter((d) => d >= from)
}

export function isOccurrenceDone(task: Task, date: LocalDate): boolean {
  return task.recurrence ? task.completions.includes(date) : task.completedAt !== undefined
}

function isClosed(task: Task, date: LocalDate): boolean {
  return task.completions.includes(date) || task.skipped.includes(date)
}

export function overdueTasks(tasks: Task[], today: LocalDate): Overdue[] {
  const result: Overdue[] = []
  const yesterday = addDays(today, -1)
  for (const task of tasks) {
    if (!task.date) continue
    if (!task.recurrence) {
      if (task.date < today && task.completedAt === undefined) {
        result.push({ task, latest: task.date, missedCount: 1 })
      }
      continue
    }
    const missed = occurrences(task, task.date, yesterday).filter((d) => !isClosed(task, d))
    if (missed.length) {
      result.push({ task, latest: missed[missed.length - 1], missedCount: missed.length })
    }
  }
  return result
}

export function completeOccurrence(
  task: Task,
  date: LocalDate,
  today: LocalDate,
  nowMs: number,
): Partial<Task> {
  if (!task.recurrence) return { completedAt: nowMs }
  void today
  const older = task.date
    ? occurrences(task, task.date, addDays(date, -1)).filter((d) => !isClosed(task, d))
    : []
  return {
    completions: task.completions.includes(date) ? task.completions : [...task.completions, date],
    skipped: [...task.skipped, ...older],
  }
}

function stripMeta(task: Task): NewTask {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = task
  void _id; void _c; void _u
  return rest
}

export function splitSeries(
  task: Task,
  from: LocalDate,
): { original: Partial<Task>; next: NewTask } {
  const rec = task.recurrence
  if (!rec) throw new Error('splitSeries: görev tekrarlı değil')
  let nextEnd = rec.end
  if (rec.end.type === 'count' && task.date) {
    const before = occurrences(task, task.date, addDays(from, -1)).length
    nextEnd = { type: 'count', count: Math.max(1, rec.end.count - before) }
  }
  const rest = stripMeta(task)
  // Materialize implicit defaults from the original start so the series does not drift.
  // Known limitation: a yearly Feb 29 series split on a clamped Feb 28 drifts to the 28th.
  const base: Recurrence = { ...rec }
  if (task.date) {
    if (rec.freq === 'monthly' && base.byMonthDay === undefined) base.byMonthDay = parts(task.date)[2]
    if (rec.freq === 'weekly' && !base.byWeekday?.length) base.byWeekday = [isoWeekday(task.date)]
  }
  return {
    original: { recurrence: { ...rec, end: { type: 'until', date: addDays(from, -1) } } },
    next: {
      ...rest,
      date: from,
      recurrence: { ...base, end: nextEnd },
      completions: task.completions.filter((d) => d >= from),
      skipped: task.skipped.filter((d) => d >= from),
      completedAt: undefined,
    },
  }
}

export function detachOccurrence(
  task: Task,
  date: LocalDate,
): { original: Partial<Task>; single: NewTask } {
  const rest = stripMeta(task)
  return {
    original: { skipped: task.skipped.includes(date) ? task.skipped : [...task.skipped, date] },
    single: {
      ...rest,
      date,
      recurrence: undefined,
      completions: [],
      skipped: [],
      completedAt: undefined,
    },
  }
}
