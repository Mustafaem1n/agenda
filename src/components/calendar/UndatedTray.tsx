import { useDraggable } from '@dnd-kit/core'
import type { Task } from '../../db/types'
import { useUI } from '../../state/ui'

function Item({ task }: { task: Task }) {
  const selectTask = useUI((s) => s.selectTask)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `undated:${task.id}`, data: { taskId: task.id } })
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="chip tray-item"
      style={{ transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, opacity: isDragging ? 0.6 : 1, position: 'relative', zIndex: isDragging ? 20 : undefined }}
      onClick={() => selectTask(task.id)}
    >
      {task.title}
    </button>
  )
}

export function UndatedTray({ tasks }: { tasks: Task[] }) {
  return (
    <section className="tray" aria-label="Tarihsiz görevler">
      <h3>Tarihsiz görevler</h3>
      {tasks.length === 0 ? <p className="tray-empty">Tarihsiz görev yok</p> : tasks.map((t) => <Item key={t.id} task={t} />)}
    </section>
  )
}
