import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { LocalDate } from '../../db/types'
import { formatLongTR } from '../../lib/dates'
import { useToday } from '../../state/useToday'
import { holidaysOn } from '../../lib/holidays'
import { NoteEditor } from '../notes/NoteEditor'
import { TaskRow } from '../tasks/TaskRow'
import { toggleTask } from '../tasks/toggleTask'
import { occurrencesOn } from './MonthView'

export function DayPage({ date }: { date: LocalDate }) {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const today = useToday()
  const rows = occurrencesOn(tasks ?? [], date, date).get(date) ?? []
  return (
    <div className="day-page">
      <h2>{formatLongTR(date)}</h2>
      {holidaysOn(date).map((h) => (
        <p key={h.name} className="month-holiday">{h.name}{h.half ? ' (yarım gün)' : ''}</p>
      ))}
      {rows.length === 0 ? <p>Bu gün için görev yok.</p> : (
        <ul className="task-list">
          {rows.map((t) => (
            <TaskRow key={t.id} task={t} occDate={date} onToggle={() => void toggleTask(t, date, today)} />
          ))}
        </ul>
      )}
      <h3>Günlük not</h3>
      <NoteEditor date={date} />
    </div>
  )
}
