import type { LocalDate, Recurrence, Task } from '../db/types'
import { addDays, dayDiff } from './dates'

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

/** Görünen örnekler: atlanmış/ayrılmış örnekler düşülür. */
export function visibleOccurrences(task: Task, from: LocalDate, to: LocalDate): LocalDate[] {
  const all = occurrences(task, from, to)
  return task.recurrence ? all.filter((d) => !task.skipped.includes(d)) : all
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
  // Yalnızca bugünden önceki kapanmamış örnekler kendiliğinden atlanır.
  const limit = addDays(date < today ? date : today, -1)
  const older = task.date
    ? occurrences(task, task.date, limit).filter((d) => !isClosed(task, d))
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
  const cutEnd = addDays(from, -1)
  const before = task.date ? occurrences(task, task.date, cutEnd).length : 0
  let nextEnd = rec.end
  let originalEnd: Recurrence['end'] = { type: 'until', date: cutEnd }
  if (rec.end.type === 'count') {
    nextEnd = { type: 'count', count: Math.max(1, rec.end.count - before) }
    originalEnd = { type: 'count', count: Math.max(1, Math.min(rec.end.count, before)) }
  } else if (rec.end.type === 'until' && rec.end.date < cutEnd) {
    originalEnd = rec.end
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
    original: { recurrence: { ...rec, end: originalEnd } },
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

type SeriesFields = Pick<Task, 'date' | 'completions' | 'skipped' | 'recurrence'>

/** Seriyi bütünüyle `delta` gün kaydırır: başlangıç, tamamlanan/atlanan tarihler, UNTIL, hafta günleri ve ayın günü. */
export function shiftSeries(task: SeriesFields, delta: number): Partial<Task> {
  const patch: Partial<Task> = {
    date: task.date ? addDays(task.date, delta) : task.date,
    completions: task.completions.map((d) => addDays(d, delta)),
    skipped: task.skipped.map((d) => addDays(d, delta)),
  }
  const rec = task.recurrence
  if (rec && delta !== 0) {
    const next: Recurrence = { ...rec }
    if (rec.end.type === 'until') next.end = { type: 'until', date: addDays(rec.end.date, delta) }
    if (rec.freq === 'weekly' && rec.byWeekday?.length) {
      next.byWeekday = rec.byWeekday.map((w) => ((((w - 1 + delta) % 7) + 7) % 7) + 1)
    }
    if (rec.freq === 'monthly' && rec.byMonthDay !== undefined && patch.date) {
      next.byMonthDay = parts(patch.date)[2]
    }
    patch.recurrence = next
  }
  return patch
}

/**
 * "Bundan sonrakiler" taşıma: `occDate` ve sonrasındaki örnekler `newDate`'e kayan yeni seriye geçer.
 * Kesim serinin ilk örneğinde veya öncesindeyse null döner; çağıran "Hepsi" olarak uygular.
 */
export function moveFollowing(
  task: Task,
  occDate: LocalDate,
  newDate: LocalDate,
): { original: Partial<Task>; next: NewTask } | null {
  if (!task.recurrence || !task.date) return null
  const cut = occDate < newDate ? occDate : newDate
  if (cut <= task.date) return null
  const { next } = splitSeries(task, occDate)
  const { original } = splitSeries(task, cut)
  return { original, next: { ...next, ...shiftSeries(next, dayDiff(occDate, newDate)) } }
}

/** Tekrarlı görevden silme: güncelleme yaması ya da görevin tamamen silinmesi ('delete'). */
export function deleteScopePatch(
  task: Task,
  date: LocalDate,
  scope: 'one' | 'following' | 'all',
): Partial<Task> | 'delete' {
  if (!task.recurrence || !task.date || scope === 'all') return 'delete'
  if (scope === 'one') return { skipped: task.skipped.includes(date) ? task.skipped : [...task.skipped, date] }
  if (date <= task.date) return 'delete'
  return splitSeries(task, date).original
}
