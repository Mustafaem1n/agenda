import { updateTask } from '../../db/repo'
import type { LocalDate, Task } from '../../db/types'
import { completeOccurrence } from '../../lib/recurrence'

export async function toggleTask(task: Task, date: LocalDate | undefined, today: LocalDate): Promise<void> {
  if (!task.recurrence) {
    await updateTask(task.id, task.completedAt !== undefined ? { completedAt: undefined } : completeOccurrence(task, today, today, Date.now()))
    return
  }
  if (!date) return
  if (task.completions.includes(date)) {
    await updateTask(task.id, { completions: task.completions.filter((d) => d !== date) })
  } else {
    await updateTask(task.id, completeOccurrence(task, date, today, Date.now()))
  }
}
