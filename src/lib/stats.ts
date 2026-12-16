import type { LocalDate, Note, Tag, Task } from '../db/types'
import { addDays, toLocalDate } from './dates'
import { plainText } from './markdown'
import { overdueTasks } from './recurrence'

export interface WeeklyStats {
  completed: number
  prevCompleted: number
  perDay: number[]
  overdue: { title: string }[]
  notesWritten: number
  byTag: { name: string; color: string; count: number }[]
}

function completionDates(t: Task): LocalDate[] {
  if (t.recurrence) return t.completions
  return t.completedAt === undefined ? [] : [toLocalDate(new Date(t.completedAt))]
}

export function weeklyStats(tasks: Task[], notes: Note[], tags: Tag[], weekOf: LocalDate, today: LocalDate): WeeklyStats {
  const end = addDays(weekOf, 6)
  const prevStart = addDays(weekOf, -7)
  const prevEnd = addDays(weekOf, -1)
  const perDay = [0, 0, 0, 0, 0, 0, 0]
  const tagCount = new Map<string, number>()
  let completed = 0
  let prevCompleted = 0
  for (const t of tasks) {
    for (const d of completionDates(t)) {
      if (d >= weekOf && d <= end) {
        completed++
        perDay[Math.round((Date.parse(d) - Date.parse(weekOf)) / 86400000)]++
        for (const id of t.tagIds) tagCount.set(id, (tagCount.get(id) ?? 0) + 1)
      } else if (d >= prevStart && d <= prevEnd) prevCompleted++
    }
  }
  const notesWritten = notes.filter((n) => {
    const d = toLocalDate(new Date(n.createdAt))
    if (d < weekOf || d > end) return false
    return !(n.kind === 'daily' && plainText(n.content) === '')
  }).length
  const byTag = tags
    .map((t) => ({ name: t.name, color: t.color, count: tagCount.get(t.id) ?? 0 }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count)
  return {
    completed,
    prevCompleted,
    perDay,
    overdue: overdueTasks(tasks, today).map((o) => ({ title: o.task.title })),
    notesWritten,
    byTag,
  }
}
