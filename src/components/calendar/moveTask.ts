import { db } from '../../db/db'
import { createTask, updateTask } from '../../db/repo'
import type { LocalDate, Task } from '../../db/types'
import { addDays, fromLocal } from '../../lib/dates'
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
  if (!task.recurrence) {
    await updateTask(task.id, { date: newDate })
    return
  }
  const scope = await chooseScope()
  if (!scope) return
  if (scope === 'one') {
    const { original, single } = detachOccurrence(task, occDate)
    await updateTask(task.id, original)
    await createTask({ ...single, date: newDate })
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
    await createTask({ ...next, date: newDate, recurrence: rec })
  } else if (task.date) {
    const delta = dayDiff(occDate, newDate)
    const patch: Partial<Task> = {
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
