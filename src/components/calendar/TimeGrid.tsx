import { useEffect, useRef, useState } from 'react'
import { DndContext, MouseSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { createTask } from '../../db/repo'
import type { LocalDate, Tag, Task } from '../../db/types'
import { fromLocal, minutesOf, timeOf, toLocalDate } from '../../lib/dates'
import { useUI } from '../../state/ui'
import { ScopeDialog, type Scope } from '../tasks/ScopeDialog'
import { DAY_END_MIN, DEFAULT_DURATION_MIN, PX_PER_HOUR, SLOT_MIN, fitRange, layoutDay, resize, timeToY, yToTime } from './gridMath'
import { occurrencesOn } from './MonthView'
import { handleSlotDrop, moveTaskToSlot } from './moveTask'
import { UndatedTray } from './UndatedTray'

const DAY_NAMES = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const HOURS = Array.from({ length: 24 }, (_, h) => h)
type ChooseScope = () => Promise<Scope | null>

function endOf(t: Task): number {
  const s = minutesOf(t.start!)
  const e = t.end ? minutesOf(t.end) : s + DEFAULT_DURATION_MIN
  return Math.min(DAY_END_MIN, Math.max(e, s + SLOT_MIN))
}

function Block({ task, date, color, col, cols, chooseScope }: {
  task: Task; date: LocalDate; color: string; col: number; cols: number; chooseScope: ChooseScope
}) {
  const selectTask = useUI((s) => s.selectTask)
  const setSelectedDate = useUI((s) => s.setSelectedDate)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `${task.id}:${date}`, data: { taskId: task.id, occDate: date } })
  const [previewEnd, setPreviewEnd] = useState<number>()
  const cleanup = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => cleanup.current?.(), [])
  const startMin = minutesOf(task.start!)
  const endMin = previewEnd ?? endOf(task)
  const done = task.recurrence ? task.completions.includes(date) : task.completedAt !== undefined

  const onResizeStart = (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    const y0 = e.clientY
    const origEnd = timeOf(endOf(task))
    const delta = (ev: PointerEvent) => Math.round((((ev.clientY - y0) / PX_PER_HOUR) * 60) / SLOT_MIN) * SLOT_MIN
    const move = (ev: PointerEvent) => setPreviewEnd(minutesOf(resize(task.start!, origEnd, delta(ev)).end))
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      cleanup.current = undefined
    }
    const cancel = () => { stop(); setPreviewEnd(undefined) }
    const up = (ev: PointerEvent) => {
      stop()
      setPreviewEnd(undefined)
      const next = resize(task.start!, origEnd, delta(ev))
      if (next.end !== origEnd) void moveTaskToSlot(task, date, date, task.start!, next.end, chooseScope)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    cleanup.current = stop
  }

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      className="tg-block"
      data-task={task.id}
      style={{
        top: (startMin * PX_PER_HOUR) / 60,
        height: Math.max(12, ((endMin - startMin) * PX_PER_HOUR) / 60),
        left: `${(col / cols) * 100}%`,
        width: `${100 / cols}%`,
        background: color,
        textDecoration: done ? 'line-through' : undefined,
        opacity: isDragging ? 0.6 : 1,
        transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
        zIndex: isDragging ? 20 : undefined,
      }}
      onClick={(e) => { e.stopPropagation(); setSelectedDate(date); selectTask(task.id, date) }}
    >
      <span className="tg-block-time">{task.start}</span> {task.title}
      <span className="tg-resize" data-testid="resize-handle" onPointerDown={onResizeStart} onMouseDown={(e) => e.stopPropagation()} />
    </div>
  )
}

function Column({ date, today, now, tasks, tags, chooseScope }: {
  date: LocalDate; today: boolean; now: Date; tasks: Task[]; tags: Map<string, Tag>; chooseScope: ChooseScope
}) {
  const selectTask = useUI((s) => s.selectTask)
  const setSelectedDate = useUI((s) => s.setSelectedDate)
  const { setNodeRef, isOver } = useDroppable({ id: date })
  const colRef = useRef<HTMLDivElement | null>(null)
  const [sel, setSel] = useState<{ a: number; b: number }>()
  const timed = tasks.filter((t) => t.start)
  const layout = new Map(layoutDay(timed.map((t) => ({ id: t.id, start: t.start!, end: timeOf(endOf(t)) }))).map((l) => [l.id, l]))

  const create = async (start: number, end: number) => {
    const r = fitRange(start, end - start)
    const t = await createTask({ title: 'Yeni görev', date, start: r.start, end: r.end })
    setSelectedDate(date)
    selectTask(t.id)
  }
  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    const top = colRef.current!.getBoundingClientRect().top
    const yOf = (ev: { clientY: number }) => ev.clientY - top
    const y0 = yOf(e)
    let moved = false
    const move = (ev: MouseEvent) => {
      if (Math.abs(yOf(ev) - y0) > 4) moved = true
      if (moved) setSel({ a: y0, b: yOf(ev) })
    }
    const up = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      setSel(undefined)
      const y1 = yOf(ev)
      if (!moved) {
        const s = minutesOf(yToTime(y0 - (SLOT_MIN * PX_PER_HOUR) / 120))
        void create(s, s + DEFAULT_DURATION_MIN)
        return
      }
      const s = minutesOf(yToTime(Math.min(y0, y1)))
      const en = minutesOf(yToTime(Math.max(y0, y1)))
      void create(s, Math.max(en, s + SLOT_MIN))
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  const nowMin = now.getHours() * 60 + now.getMinutes()

  return (
    <div
      ref={(el) => { colRef.current = el; setNodeRef(el) }}
      className={`tg-col${isOver ? ' tg-col-over' : ''}`}
      data-date={date}
      data-today={today ? 'true' : undefined}
      onMouseDown={onMouseDown}
    >
      {timed.map((t) => {
        const l = layout.get(t.id)!
        return <Block key={t.id} task={t} date={date} color={tags.get(t.tagIds[0])?.color ?? 'var(--ink)'} col={l.col} cols={l.cols} chooseScope={chooseScope} />
      })}
      {sel && (
        <div
          className="tg-sel"
          style={{ top: timeToY(yToTime(Math.min(sel.a, sel.b))), height: Math.max(((SLOT_MIN) * PX_PER_HOUR) / 60, timeToY(yToTime(Math.max(sel.a, sel.b))) - timeToY(yToTime(Math.min(sel.a, sel.b)))) }}
        />
      )}
      {today && <div className="tg-now" data-testid="now-line" style={{ top: (nowMin * PX_PER_HOUR) / 60 }} />}
    </div>
  )
}

export function TimeGrid({ days, showTray = false }: { days: LocalDate[]; showTray?: boolean }) {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const tagList = useLiveQuery(() => db.tags.toArray(), [])
  const selectTask = useUI((s) => s.selectTask)
  const setSelectedDate = useUI((s) => s.setSelectedDate)
  const [now, setNow] = useState(() => new Date())
  const [scopeAsk, setScopeAsk] = useState(false)
  const resolver = useRef<((s: Scope | null) => void) | undefined>(undefined)
  const scroller = useRef<HTMLDivElement>(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }))

  useEffect(() => { if (scroller.current) scroller.current.scrollTop = timeToY('07:00') }, [])
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(id)
  }, [])

  const all = tasks ?? []
  const byDate = occurrencesOn(all, days[0], days[days.length - 1])
  const tags = new Map((tagList ?? []).map((t) => [t.id, t]))
  const today = toLocalDate(now)
  const undated = all.filter((t) => !t.date && t.completedAt === undefined)
  const chooseScope: ChooseScope = () => new Promise<Scope | null>((resolve) => { resolver.current = resolve; setScopeAsk(true) })
  const answer = (s: Scope | null) => { setScopeAsk(false); resolver.current?.(s); resolver.current = undefined }

  const onDragEnd = (e: DragEndEvent) => {
    const data = e.active.data.current as { taskId: string; occDate?: LocalDate } | undefined
    const rect = e.active.rect.current.translated
    if (!e.over || !rect) return
    void handleSlotDrop(data, String(e.over.id), yToTime(rect.top - e.over.rect.top), chooseScope)
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="tg-scroll" ref={scroller} data-testid="tg-scroll">
        <div className="tg" role="grid" aria-label="Saat çizelgesi" style={{ ['--tg-cols' as string]: days.length }}>
          <div className="tg-row tg-head">
            <span />
            {days.map((d) => (
              <span key={d} className="tg-dayname" role="columnheader">{DAY_NAMES[fromLocal(d).getDay()]} {Number(d.slice(8))}</span>
            ))}
          </div>
          <div className="tg-row tg-allday" aria-label="Tüm gün">
            <span className="tg-gutter">tüm gün</span>
            {days.map((d) => (
              <div key={d} className="tg-allday-cell" data-allday={d}>
                {(byDate.get(d) ?? []).filter((t) => !t.start).map((t) => (
                  <button key={t.id} type="button" className="month-strip" style={{ background: tags.get(t.tagIds[0])?.color ?? 'var(--ink)' }}
                    onClick={() => { setSelectedDate(d); selectTask(t.id, d) }}>{t.title}</button>
                ))}
              </div>
            ))}
          </div>
          <div className="tg-row tg-body">
            <div className="tg-hours">
              {HOURS.map((h) => <span key={h} className="tg-hour" style={{ height: PX_PER_HOUR }}>{String(h).padStart(2, '0')}:00</span>)}
            </div>
            {days.map((d) => (
              <Column key={d} date={d} today={d === today} now={now} tasks={byDate.get(d) ?? []} tags={tags} chooseScope={chooseScope} />
            ))}
          </div>
        </div>
      </div>
      {showTray && <UndatedTray tasks={undated} />}
      {scopeAsk && <ScopeDialog onChoose={answer} onCancel={() => answer(null)} />}
    </DndContext>
  )
}
