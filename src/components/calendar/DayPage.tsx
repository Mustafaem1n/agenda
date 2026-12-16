import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { getOrCreateDailyNote, updateNote } from '../../db/repo'
import type { LocalDate } from '../../db/types'
import { formatLongTR, toLocalDate } from '../../lib/dates'
import { holidaysOn } from '../../lib/holidays'
import { TaskRow } from '../tasks/TaskRow'
import { toggleTask } from '../tasks/toggleTask'
import { occurrencesOn } from './MonthView'

type Node = { type?: string; text?: string; content?: Node[] }
const textOf = (n: unknown): string => {
  const node = n as Node | undefined
  if (!node) return ''
  if (node.text !== undefined) return node.text
  return (node.content ?? []).map(textOf).join(node.type === 'doc' ? '\n' : '')
}
const toDoc = (text: string) =>
  text ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } : { type: 'doc', content: [] }

function DailyNote({ date }: { date: LocalDate }) {
  const res = useLiveQuery(async () => ({ date, content: (await db.notes.where('dailyDate').equals(date).first())?.content ?? null }), [date])
  if (!res || res.date !== date) return null
  return <NoteArea key={date} date={date} initial={textOf(res.content)} />
}

function NoteArea({ date, initial }: { date: LocalDate; initial: string }) {
  const [text, setText] = useState(initial)
  const latest = useRef(initial)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const flush = async () => {
    clearTimeout(timer.current)
    if (!dirty.current) return
    const text = latest.current
    try {
      const note = await getOrCreateDailyNote(date)
      await updateNote(note.id, { content: toDoc(text) })
      if (latest.current === text) dirty.current = false
    } catch {
      dirty.current = true
    }
  }
  useEffect(() => () => { void flush() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <textarea
      className="dashed-input day-note"
      aria-label="Günlük not"
      placeholder="Günün notu…"
      rows={6}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        latest.current = e.target.value
        dirty.current = true
        clearTimeout(timer.current)
        timer.current = setTimeout(() => void flush(), 800)
      }}
      onBlur={() => void flush()}
    />
  )
}

export function DayPage({ date }: { date: LocalDate }) {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const today = toLocalDate(new Date())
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
      <DailyNote date={date} />
    </div>
  )
}
