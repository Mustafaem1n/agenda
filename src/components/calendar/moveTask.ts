import { db } from '../../db/db'
import { createTask, updateTask } from '../../db/repo'
import type { LocalDate, LocalTime, Task } from '../../db/types'
import { addDays, fromLocal, minutesOf, timeOf } from '../../lib/dates'
import { DAY_END_MIN, DEFAULT_DURATION_MIN } from './gridMath'
import { detachOccurrence, splitSeries } from '../../lib/recurrence'
import type { Scope } from '../tasks/ScopeDialog'

const dayDiff = (a: LocalDate, b: LocalDate) => Math.round((fromLocal(b).getTime() - fromLocal(a).getTime()) / 86400000)

const isoDow = (d: LocalDate) => ((fromLocal(d).getDay() + 6) % 7) + 1

export async function moveTaskToDate(
  task: Task,
  occDate: LocalDate,
  newDate: LocalDate,
  chooseScope: () => Promise<Scope | null>,
): Promise<void> {
  if (occDate === newDate) return
  await moveCore(task, occDate, newDate, {}, chooseScope)
}

/** Saat çizelgesinde taşı/yeniden boyutla: tarih + başlangıç + bitiş birlikte değişir. */
export async function moveTaskToSlot(
  task: Task,
  occDate: LocalDate,
  newDate: LocalDate,
  start: LocalTime,
  end: LocalTime,
  chooseScope: () => Promise<Scope | null>,
): Promise<void> {
  await moveCore(task, occDate, newDate, { start, end }, chooseScope)
}

async function moveCore(
  task: Task,
  occDate: LocalDate,
  newDate: LocalDate,
  times: { start?: LocalTime; end?: LocalTime },
  chooseScope: () => Promise<Scope | null>,
): Promise<void> {
  if (!task.recurrence) {
    await updateTask(task.id, { date: newDate, ...times })
    return
  }
  const scope = await chooseScope()
  if (!scope) return
  if (scope === 'one') {
    const { original, single } = detachOccurrence(task, occDate)
    await updateTask(task.id, original)
    await createTask({ ...single, date: newDate, ...times })
  } else if (scope === 'following') {
    const cut = occDate < newDate ? occDate : newDate
    const { original, next } = splitSeries(task, cut)
    const rec = { ...next.recurrence! }
    if (rec.freq === 'weekly') {
      const delta = isoDow(newDate) - isoDow(occDate)
      rec.byWeekday = (rec.byWeekday ?? []).map((w) => ((((w - 1 + delta) % 7) + 7) % 7) + 1)
    } else if (rec.freq === 'monthly') {
      rec.byMonthDay = Number(newDate.slice(8))
    }
    await updateTask(task.id, original)
    await createTask({ ...next, date: newDate, recurrence: rec, ...times })
  } else if (task.date) {
    const delta = dayDiff(occDate, newDate)
    const patch: Partial<Task> = {
      ...times,
      date: addDays(task.date, delta),
      completions: task.completions.map((d) => addDays(d, delta)),
      skipped: task.skipped.map((d) => addDays(d, delta)),
    }
    if (task.recurrence.end.type === 'until') {
      patch.recurrence = { ...task.recurrence, end: { type: 'until', date: addDays(task.recurrence.end.date, delta) } }
    }
    await updateTask(task.id, patch)
  }
}

/** dnd-kit onDragEnd verisi: etkin öğe {taskId, occDate}, hedef kimliği tarih. */
export async function handleDrop(
  data: { taskId: string; occDate: LocalDate } | undefined,
  overId: string | undefined,
  chooseScope: () => Promise<Scope | null>,
): Promise<void> {
  if (!data || !overId) return
  const task = await db.tasks.get(data.taskId)
  if (task) await moveTaskToDate(task, data.occDate, overId, chooseScope)
}

/** Çizelge bırakma verisi: takvimdeki blok ({taskId, occDate}) veya tarihsiz tepsi görevi ({taskId}). */
export async function handleSlotDrop(
  data: { taskId: string; occDate?: LocalDate } | undefined,
  date: LocalDate,
  start: LocalTime,
  chooseScope: () => Promise<Scope | null>,
): Promise<void> {
  if (!data) return
  const task = await db.tasks.get(data.taskId)
  if (!task) return
  const s = minutesOf(start)
  if (!data.occDate) {
    await updateTask(task.id, { date, start, end: timeOf(Math.min(DAY_END_MIN, s + DEFAULT_DURATION_MIN)) })
    return
  }
  const dur = task.start && task.end ? minutesOf(task.end) - minutesOf(task.start) : DEFAULT_DURATION_MIN
  const end = timeOf(Math.min(DAY_END_MIN, s + Math.max(15, dur)))
  await moveTaskToSlot(task, data.occDate, date, start, end, chooseScope)
}
