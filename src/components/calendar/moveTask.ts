import { db } from '../../db/db'
import { createTask, updateTask } from '../../db/repo'
import type { LocalDate, Task } from '../../db/types'
import { addDays, fromLocal } from '../../lib/dates'
import { detachOccurrence, splitSeries } from '../../lib/recurrence'
import type { Scope } from '../tasks/ScopeDialog'

const dayDiff = (a: LocalDate, b: LocalDate) => Math.round((fromLocal(b).getTime() - fromLocal(a).getTime()) / 86400000)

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
    const { original, next } = splitSeries(task, occDate)
    await updateTask(task.id, original)
    await createTask({ ...next, date: newDate })
  } else if (task.date) {
    await updateTask(task.id, { date: addDays(task.date, dayDiff(occDate, newDate)) })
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
