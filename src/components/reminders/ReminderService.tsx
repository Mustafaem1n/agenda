import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../../db/db'
import { claimReminder, markSeen, snooze, updateTask } from '../../db/repo'
import { addDays, toLocalDate } from '../../lib/dates'
import { showOSNotification } from '../../lib/notify'
import { completeOccurrence } from '../../lib/recurrence'
import { dueReminders, isMissed, parseReminderKey, reminderText } from '../../lib/reminders'
import { moveTaskToDate } from '../calendar/moveTask'
import { ReminderToasts, type ToastItem } from './ReminderToast'

const TICK_MS = 30000

export function ReminderService() {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const openedAt = useRef(new Date())
  const running = useRef(false)
  const init = useRef<Promise<void> | undefined>(undefined)

  const tick = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      const now = new Date()
      const [tasks, logs] = await Promise.all([db.tasks.toArray(), db.reminderLog.toArray()])
      const hasLog = new Set(logs.map((l) => l.key))
      for (const r of dueReminders(tasks, logs, now)) {
        const missed = isMissed(r, openedAt.current) && !hasLog.has(r.key)
        if (!(await claimReminder(r.key, now.getTime(), missed))) continue
        if (missed) continue
        const text = reminderText(r.task, r.offset)
        setToasts((cur) => (cur.some((t) => t.key === r.key) ? cur : [...cur, { key: r.key, text }]))
        showOSNotification(r.task.title, text)
      }
    } finally {
      running.current = false
    }
  }, [])

  useEffect(() => {
    // Önceki oturumda toast'u gösterilip onaylanmamış kayıtlar kaybolmasın: kaçırılan say.
    init.current ??= db.reminderLog
      .filter((l) => l.snoozedUntil === undefined && l.seenAt === undefined && !l.missed)
      .modify({ missed: true })
      .then(() => undefined)
    void init.current.then(tick)
    const id = setInterval(() => void tick(), TICK_MS)
    const onVis = () => {
      if (document.visibilityState === 'visible') void tick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [tick])

  const remove = (key: string) => setToasts((cur) => cur.filter((t) => t.key !== key))

  const close = (key: string) => {
    remove(key)
    void markSeen([key])
  }
  const onSnooze = (key: string, minutes: number) => {
    remove(key)
    void snooze(key, minutes)
  }
  const onDone = async (key: string) => {
    const { taskId, occDate } = parseReminderKey(key)
    const task = await db.tasks.get(taskId)
    if (task) {
      const today = toLocalDate(new Date())
      await updateTask(task.id, completeOccurrence(task, occDate, today, Date.now()))
    }
    close(key)
  }
  const onTomorrow = async (key: string) => {
    const { taskId, occDate } = parseReminderKey(key)
    const task = await db.tasks.get(taskId)
    if (task) await moveTaskToDate(task, occDate, addDays(occDate, 1), async () => 'one')
    close(key)
  }

  return <ReminderToasts toasts={toasts} onDone={(k) => void onDone(k)} onSnooze={onSnooze} onTomorrow={(k) => void onTomorrow(k)} onClose={close} />
}
