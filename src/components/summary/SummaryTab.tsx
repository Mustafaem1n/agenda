import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { addDays, toLocalDate, weekStart } from '../../lib/dates'
import { weeklyStats } from '../../lib/stats'
import { ShortcutCard } from '../shortcuts/ShortcutCard'
import { Habits } from './Habits'
import { WeeklyStats, weekLabel } from './WeeklyStats'

export function SummaryLeft() {
  const today = toLocalDate(new Date())
  const [week, setWeek] = useState(weekStart(today))
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const notes = useLiveQuery(() => db.notes.toArray(), [])
  const tags = useLiveQuery(() => db.tags.toArray(), [])
  if (!tasks || !notes || !tags) return <p>Yükleniyor…</p>
  const stats = weeklyStats(tasks, notes, tags, week, today)
  const todayIndex = today >= week && today <= addDays(week, 6) ? Math.round((Date.parse(today) - Date.parse(week)) / 86400000) : -1
  return (
    <div className="summary-left">
      <div className="cal-head">
        <h2>Özet</h2>
        <button type="button" className="btn" aria-label="Önceki hafta" onClick={() => setWeek(addDays(week, -7))}>←</button>
        <span className="week-label" aria-live="polite">{weekLabel(week)}</span>
        <button type="button" className="btn" aria-label="Sonraki hafta" onClick={() => setWeek(addDays(week, 7))}>→</button>
      </div>
      <WeeklyStats stats={stats} todayIndex={todayIndex} />
    </div>
  )
}

export function SummaryRight() {
  const today = toLocalDate(new Date())
  return (
    <div className="summary-right">
      <Habits today={today} />
      <section aria-label="Yedek" className="backup-slot"><p>Yedekleme yakında</p></section>
      <ShortcutCard inline />
    </div>
  )
}
