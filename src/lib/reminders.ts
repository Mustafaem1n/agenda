import type { LocalDate, LocalTime, ReminderLog, Task } from '../db/types'
import { addDays, fromLocal, toLocalDate } from './dates'
import { isOccurrenceDone, visibleOccurrences } from './recurrence'

export type DueReminder = { key: string; task: Task; occDate: LocalDate; offset: number; at: Date }

/** Başlangıç saati anahtara dahildir: saat değişince hatırlatma yeniden çalar. */
export const reminderKey = (taskId: string, occDate: LocalDate, offset: number, start: LocalTime | undefined): string =>
  `${taskId}|${occDate}|${offset}|${start ?? ''}`

export function parseReminderKey(key: string): { taskId: string; occDate: LocalDate; offset: number } {
  const [taskId, occDate, offset] = key.split('|')
  return { taskId, occDate, offset: Number(offset) }
}

export function fireTime(task: Task, occDate: LocalDate, offset: number): Date {
  const base = fromLocal(occDate, task.start ?? '09:00')
  return new Date(base.getTime() - offset * 60000)
}

export function dueReminders(tasks: Task[], logs: ReminderLog[], now: Date, lookbackDays = 7): DueReminder[] {
  const byKey = new Map(logs.map((l) => [l.key, l]))
  const nowMs = now.getTime()
  const oldest = nowMs - lookbackDays * 86400000
  const today = toLocalDate(now)
  const out: DueReminder[] = []
  for (const task of tasks) {
    if (!task.date || task.reminders.length === 0) continue
    const maxOffset = Math.max(...task.reminders)
    const from = addDays(today, -lookbackDays - 1)
    const to = addDays(today, Math.ceil(maxOffset / 1440) + 1)
    for (const occDate of visibleOccurrences(task, from, to)) {
      if (isOccurrenceDone(task, occDate)) continue
      for (const offset of task.reminders) {
        const at = fireTime(task, occDate, offset)
        if (at.getTime() > nowMs || at.getTime() < oldest) continue
        const key = reminderKey(task.id, occDate, offset, task.start)
        const log = byKey.get(key)
        if (log && !(log.snoozedUntil !== undefined && log.snoozedUntil <= nowMs)) continue
        out.push({ key, task, occDate, offset, at })
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())
}

export function isMissed(r: DueReminder, appOpenedAt: Date): boolean {
  return r.at.getTime() < appOpenedAt.getTime()
}

export function offsetLabel(offset: number): string {
  if (offset === 0) return 'şimdi'
  if (offset % 1440 === 0) return `${offset / 1440} gün sonra`
  if (offset % 60 === 0) return `${offset / 60} saat sonra`
  return `${offset} dk sonra`
}

export function reminderText(task: Task, offset: number): string {
  return `⏰ ${task.title} — ${offsetLabel(offset)} (${task.start ?? 'tüm gün'})`
}
