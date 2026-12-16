import { deleteTask, restoreTask, updateTask } from '../../db/repo'
import type { LocalDate, Task } from '../../db/types'
import { deleteScopePatch } from '../../lib/recurrence'
import type { Scope } from './ScopeDialog'
import { useUndo } from './UndoToast'

const LABELS: Record<Scope, string> = { one: 'Örnek silindi', following: 'Sonraki örnekler silindi', all: 'Görev silindi' }

/** Tekrarlı görevin bilinen bir örneğinden silmede kapsam sorulur. */
export function needsDeleteScope(task: Task, occDate: LocalDate | undefined): occDate is LocalDate {
  return !!task.recurrence && !!occDate
}

/** Görevi (veya kapsamdaki örnekleri) siler ve geri alma bildirimi gösterir. */
export async function deleteWithScope(task: Task, occDate: LocalDate | undefined, scope: Scope = 'all'): Promise<void> {
  const patch = occDate ? deleteScopePatch(task, occDate, scope) : 'delete'
  if (patch === 'delete') {
    const removed = await deleteTask(task.id)
    useUndo.getState().push(LABELS.all, () => restoreTask(removed))
    return
  }
  await updateTask(task.id, patch)
  useUndo.getState().push(LABELS[scope], () => restoreTask(task))
}
