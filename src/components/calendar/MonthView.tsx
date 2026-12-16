import { useRef, useState } from 'react'
import { DndContext, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { LocalDate, Tag, Task } from '../../db/types'
import { isoWeek, monthGrid, toLocalDate } from '../../lib/dates'
import { holidaysInRange } from '../../lib/holidays'
import { occurrences } from '../../lib/recurrence'
import { useUI } from '../../state/ui'
import { ScopeDialog, type Scope } from '../tasks/ScopeDialog'
import { handleDrop } from './moveTask'

const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']

export function occurrencesOn(tasks: Task[], from: LocalDate, to: LocalDate): Map<LocalDate, Task[]> {
  const map = new Map<LocalDate, Task[]>()
  for (const t of tasks) {
    for (const d of occurrences(t, from, to)) {
      if (t.recurrence && t.skipped.includes(d)) continue
      const list = map.get(d) ?? []
      list.push(t)
      map.set(d, list)
    }
  }
  for (const list of map.values()) list.sort((a, b) => (a.start ?? '99:99').localeCompare(b.start ?? '99:99'))
  return map
}

function Strip({ task, date, color }: { task: Task; date: LocalDate; color: string }) {
  const selectTask = useUI((s) => s.selectTask)
  const setSelectedDate = useUI((s) => s.setSelectedDate)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `${task.id}:${date}`, data: { taskId: task.id, occDate: date } })
  const done = task.recurrence ? task.completions.includes(date) : task.completedAt !== undefined
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="month-strip"
      style={{ background: color, textDecoration: done ? 'line-through' : undefined, opacity: isDragging ? 0.5 : 1 }}
      onClick={(e) => { e.stopPropagation(); setSelectedDate(date); selectTask(task.id, date) }}
    >
      {task.title}
    </button>
  )
}

function Cell({ date, month, today, selected, tasks, tags, holidays }: {
  date: LocalDate; month: number; today: LocalDate; selected: boolean; tasks: Task[]; tags: Map<string, Tag>
  holidays: { name: string; half?: boolean }[]
}) {
  const setSelectedDate = useUI((s) => s.setSelectedDate)
  const selectTask = useUI((s) => s.selectTask)
  const { setNodeRef, isOver } = useDroppable({ id: date })
  const pick = () => { setSelectedDate(date); selectTask(undefined) }
  return (
    <div
      ref={setNodeRef}
      role="gridcell"
      className={`month-cell${Number(date.slice(5, 7)) - 1 !== month ? ' month-cell-out' : ''}${selected ? ' month-cell-selected' : ''}${isOver ? ' month-cell-over' : ''}`}
      data-date={date}
      data-today={date === today ? 'true' : undefined}
      onClick={pick}
    >
      <button type="button" className="month-daynum" aria-label={`${Number(date.slice(8))}`} onClick={(e) => { e.stopPropagation(); pick() }}>
        {Number(date.slice(8))}
      </button>
      {holidays.map((h) => (
        <div key={h.name} className="month-holiday">{h.name}{h.half ? ' (yarım gün)' : ''}</div>
      ))}
      {tasks.slice(0, 2).map((t) => (
        <Strip key={t.id} task={t} date={date} color={tags.get(t.tagIds[0])?.color ?? 'var(--ink)'} />
      ))}
      {tasks.length > 2 && (
        <button type="button" className="month-more" onClick={(e) => { e.stopPropagation(); pick() }}>+{tasks.length - 2} daha</button>
      )}
    </div>
  )
}

export function MonthView() {
  const selectedDate = useUI((s) => s.selectedDate)
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const tagList = useLiveQuery(() => db.tags.toArray(), [])
  const [scopeAsk, setScopeAsk] = useState(false)
  const resolver = useRef<((s: Scope | null) => void) | undefined>(undefined)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )
  const [y, m] = selectedDate.split('-').map(Number)
  const rows = monthGrid(y, m - 1)
  const first = rows[0][0]
  const last = rows[rows.length - 1][6]
  const today = toLocalDate(new Date())
  const byDate = occurrencesOn(tasks ?? [], first, last)
  const holidays = holidaysInRange(first, last)
  const tags = new Map((tagList ?? []).map((t) => [t.id, t]))

  const chooseScope = () => new Promise<Scope | null>((resolve) => { resolver.current = resolve; setScopeAsk(true) })
  const answer = (s: Scope | null) => { setScopeAsk(false); resolver.current?.(s); resolver.current = undefined }
  const onDragEnd = (e: DragEndEvent) =>
    void handleDrop(e.active.data.current as { taskId: string; occDate: LocalDate } | undefined, e.over ? String(e.over.id) : undefined, chooseScope)

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="month-view" role="grid" aria-label="Ay görünümü">
        <div className="month-row month-head" role="row">
          <span className="month-wk">Hf</span>
          {DAYS.map((d) => <span key={d} role="columnheader">{d}</span>)}
        </div>
        {rows.map((row) => (
          <div key={row[0]} className="month-row" role="row">
            <span className="month-wk">{isoWeek(row[0])}</span>
            {row.map((d) => (
              <Cell
                key={d}
                date={d}
                month={m - 1}
                today={today}
                selected={d === selectedDate}
                tasks={byDate.get(d) ?? []}
                tags={tags}
                holidays={holidays.get(d) ?? []}
              />
            ))}
          </div>
        ))}
      </div>
      {scopeAsk && <ScopeDialog onChoose={answer} onCancel={() => answer(null)} />}
    </DndContext>
  )
}
