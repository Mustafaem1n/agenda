import type { LocalDate, Task } from '../../db/types'
import { formatTR } from '../../lib/dates'
import { isOccurrenceDone } from '../../lib/recurrence'
import { useUI } from '../../state/ui'
import { Stamp } from '../shell/Stamp'

export interface TaskRowProps {
  task: Task
  occDate?: LocalDate
  onToggle: () => void
  missedCount?: number
  showDate?: boolean
}

export function TaskRow({ task, occDate, onToggle, missedCount, showDate }: TaskRowProps) {
  const selectedTaskId = useUI((s) => s.selectedTaskId)
  const selectTask = useUI((s) => s.selectTask)
  const done = isOccurrenceDone(task, occDate ?? task.date ?? '')
  const label = missedCount && missedCount > 1 ? `${task.title} · ${missedCount} kez kaçırıldı` : task.title
  const time = task.start ? (task.end ? `${task.start}–${task.end}` : task.start) : ''
  return (
    <li className={`task-row${selectedTaskId === task.id ? ' task-row-selected' : ''}`}>
      <input
        type="checkbox"
        className="task-check"
        checked={done}
        onChange={onToggle}
        aria-label={`Tamamla: ${task.title}`}
      />
      <button
        type="button"
        className="task-row-title"
        style={done ? { textDecoration: 'line-through' } : undefined}
        onClick={() => selectTask(task.id, occDate)}
      >
        {label}
      </button>
      {task.priority === 1 && <Stamp>YÜKSEK</Stamp>}
      {(showDate && occDate) || time ? (
        <span className="task-row-meta">{[showDate && occDate ? formatTR(occDate) : '', time].filter(Boolean).join(' ')}</span>
      ) : null}
    </li>
  )
}
