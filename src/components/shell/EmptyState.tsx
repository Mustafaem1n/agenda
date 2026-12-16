import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { createNote, createTask, ensureTags } from '../../db/repo'
import { addDays, toLocalDate } from '../../lib/dates'

export async function addSampleData(now: Date): Promise<void> {
  const today = toLocalDate(now)
  const weekday = ((now.getDay() + 6) % 7) + 1 // 1=Pzt..7=Paz
  const [ev] = await ensureTags(['ev'])
  const [saglik] = await ensureTags(['sağlık'])
  await createTask({ title: 'Kahvaltı', date: today, start: '09:00', tagIds: [ev] })
  await createTask({ title: 'Dişçi', date: addDays(today, 1), start: '14:00', tagIds: [saglik], reminders: [30] })
  await createTask({
    title: 'Spor',
    date: today,
    start: '19:30',
    recurrence: { freq: 'weekly', byWeekday: [weekday], end: { type: 'never' } },
  })
  const item = (text: string) => ({
    type: 'taskItem',
    attrs: { checked: false },
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  })
  await createNote({
    title: 'Hoş geldin',
    kind: 'list',
    pinned: true,
    content: { type: 'doc', content: [{ type: 'taskList', content: [item('Bir görev ekle'), item('Yedek almayı unutma')] }] },
  })
}

export function EmptyState() {
  const counts = useLiveQuery(async () => ({ t: await db.tasks.count(), n: await db.notes.count() }), [])
  if (!counts || counts.t > 0 || counts.n > 0) return null
  return (
    <div className="empty-state card">
      <h2>Ajanda'ya hoş geldin</h2>
      <p>Hızlı ekleme çubuğuna şöyle yazabilirsin: <code>yarın 14:00 dişçi #sağlık h30dk</code></p>
      <p>Tüm kısayolları görmek için <kbd>?</kbd> tuşuna bas.</p>
      <p>Verilerin yalnızca bu cihazda durur; düzenli olarak yedek almayı unutma.</p>
      <button type="button" className="btn btn-primary" onClick={() => void addSampleData(new Date())}>Örnek görevler ekle</button>
    </div>
  )
}
