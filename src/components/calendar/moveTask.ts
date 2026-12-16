import { db } from '../../db/db'
import { createTask, updateTask } from '../../db/repo'
import type { LocalDate, LocalTime, Task } from '../../db/types'
import { dayDiff, minutesOf } from '../../lib/dates'
import { DEFAULT_DURATION_MIN, fitRange } from './gridMath'
import { detachOccurrence, moveFollowing, shiftSeries } from '../../lib/recurrence'
import type { Scope } from '../tasks/ScopeDialog'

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
    return
  }
  if (scope === 'following') {
    const split = moveFollowing(task, occDate, newDate)
    if (split) {
      await updateTask(task.id, split.original)
      await createTask({ ...split.next, ...times })
      return
    }
  }
  // 'all' ya da ilk örnekten başlayan 'following': seri yerinde kayar
  await updateTask(task.id, { ...shiftSeries(task, dayDiff(occDate, newDate)), ...times })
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
    await updateTask(task.id, { date, ...fitRange(s, DEFAULT_DURATION_MIN) })
    return
  }
  const dur = task.start && task.end ? minutesOf(task.end) - minutesOf(task.start) : DEFAULT_DURATION_MIN
  const r = fitRange(s, dur)
  await moveTaskToSlot(task, data.occDate, date, r.start, r.end, chooseScope)
}
