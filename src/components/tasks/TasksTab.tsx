import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { LocalDate, Task } from '../../db/types'
import { addDays, formatTR, toLocalDate } from '../../lib/dates'
import { isOccurrenceDone, occurrences, overdueTasks } from '../../lib/recurrence'
import { TaskRow } from './TaskRow'
import { toggleTask as toggle } from './toggleTask'
import { markSeen } from '../../db/repo'
import { parseReminderKey } from '../../lib/reminders'

interface Row { task: Task; date?: LocalDate; missedCount?: number }

const byDateTime = (a: Row, b: Row) =>
  (a.date ?? '').localeCompare(b.date ?? '') || (a.task.start ?? '99:99').localeCompare(b.task.start ?? '99:99')

export function TasksTab() {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const tags = useLiveQuery(() => db.tags.toArray(), [])
  const missedLogs = useLiveQuery(() => db.reminderLog.filter((l) => l.missed === true && l.seenAt === undefined).toArray(), [])
  const [tagFilter, setTagFilter] = useState<string | undefined>()
  if (!tasks || !tags) return <p>Yükleniyor…</p>

  const today = toLocalDate(new Date())
  const horizon = addDays(today, 7)
  const visible = tagFilter ? tasks.filter((t) => t.tagIds.includes(tagFilter)) : tasks

  const overdue = overdueTasks(visible, today).map((o): Row => ({ task: o.task, date: o.latest, missedCount: o.missedCount }))
  const todayRows: Row[] = []
  const upcoming: Row[] = []
  const undated: Row[] = []
  for (const task of visible) {
    if (!task.date) {
      if (task.completedAt === undefined) undated.push({ task })
      continue
    }
    if (task.recurrence) {
      for (const d of occurrences(task, today, horizon)) {
        ;(d === today ? todayRows : upcoming).push({ task, date: d })
      }
    } else if (task.completedAt === undefined) {
      if (task.date === today) todayRows.push({ task, date: task.date })
      else if (task.date > today && task.date <= horizon) upcoming.push({ task, date: task.date })
    }
  }
  todayRows.sort(byDateTime)
  upcoming.sort(byDateTime)
  const completed = visible
    .filter((t) => !t.recurrence && t.completedAt !== undefined)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .slice(0, 50)

  const renderRows = (rows: Row[], showDate = false) => (
    <ul className="task-list">
      {rows.map((r) => (
        <TaskRow
          key={`${r.task.id}:${r.date ?? ''}`}
          task={r.task}
          occDate={r.date}
          missedCount={r.missedCount}
          showDate={showDate}
          onToggle={() => void toggle(r.task, r.date, today)}
        />
      ))}
    </ul>
  )
  const missedItems = (missedLogs ?? []).flatMap((l) => {
    const { taskId, occDate } = parseReminderKey(l.key)
    const task = tasks.find((t) => t.id === taskId)
    return task && !isOccurrenceDone(task, occDate) ? [{ key: l.key, task, occDate }] : []
  })
  const section = (title: string, rows: Row[], showDate = false) =>
    rows.length === 0 ? null : (
      <section className="task-section" aria-label={title}>
        <h3>{title}</h3>
        {renderRows(rows, showDate)}
      </section>
    )

  return (
    <div className="tasks-tab">
      <h2>Görevler</h2>
      {missedItems.length > 0 && (
        <section className="task-section" aria-label="KAÇIRILANLAR">
          <h3>KAÇIRILANLAR</h3>
          <ul className="missed-list">
            {missedItems.map((m) => (
              <li key={m.key}>
                <span>{m.task.title} — {formatTR(m.occDate)} {m.task.start ?? 'tüm gün'}</span>{' '}
                <button type="button" className="btn" onClick={() => void markSeen([m.key])}>Görüldü</button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn" onClick={() => void markSeen(missedItems.map((m) => m.key))}>Tümünü görüldü say</button>
        </section>
      )}
      <div className="tag-filter" role="group" aria-label="Etiket süzgeci">
        <button type="button" className="chip" aria-pressed={!tagFilter} onClick={() => setTagFilter(undefined)}>Tümü</button>{' '}
        {tags.map((t) => (
          <button
            key={t.id}
            type="button"
            className="chip"
            aria-pressed={tagFilter === t.id}
            style={tagFilter === t.id ? { background: t.color, color: 'var(--paper)' } : undefined}
            onClick={() => setTagFilter(tagFilter === t.id ? undefined : t.id)}
          >
            #{t.name}
          </button>
        ))}
      </div>
      {section('GECİKENLER', overdue, true)}
      {section('Bugün', todayRows)}
      {section('Yaklaşan', upcoming, true)}
      {section('Tarihsiz', undated)}
      <details className="task-section">
        <summary>Tamamlanan ({completed.length})</summary>
        <ul className="task-list">
          {completed.map((t) => (
            <TaskRow key={t.id} task={t} occDate={t.date} onToggle={() => void toggle(t, t.date, today)} />
          ))}
        </ul>
      </details>
    </div>
  )
}
