import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask, ensureTags } from '../../db/repo'
import { addDays, toLocalDate } from '../../lib/dates'
import { TasksTab } from './TasksTab'

const today = toLocalDate(new Date())

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear()])
})

describe('TasksTab', () => {
  it('bölümleri sırayla gösterir', async () => {
    await createTask({ title: 'dünkü', date: addDays(today, -1) })
    await createTask({ title: 'bugünkü', date: today })
    await createTask({ title: 'yarınki', date: addDays(today, 1) })
    await createTask({ title: 'uzak', date: addDays(today, 30) })
    await createTask({ title: 'tarihsizdir' })
    await createTask({ title: 'bitmiş', completedAt: Date.now() })
    render(<TasksTab />)
    await screen.findByText('bugünkü')
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(heads).toEqual(['GECİKENLER', 'Bugün', 'Yaklaşan', 'Tarihsiz'])
    expect(screen.queryByText('uzak')).not.toBeInTheDocument()
    expect(screen.getByText(/Tamamlanan/)).toBeInTheDocument()
  })

  it('3 gün kaçırılan tekrarlı görev GECİKENLER\'de tek satır', async () => {
    await createTask({ title: 'Spor', date: addDays(today, -3), recurrence: { freq: 'daily', end: { type: 'never' } } })
    render(<TasksTab />)
    const sec = await screen.findByRole('region', { name: 'GECİKENLER' })
    expect(within(sec).getByText('Spor · 3 kez kaçırıldı')).toBeInTheDocument()
    expect(within(sec).getAllByRole('listitem')).toHaveLength(1)
  })

  it('kutuya tıklayınca görev tamamlanır ve üstü çizilir', async () => {
    const t = await createTask({ title: 'kitap', date: today })
    render(<TasksTab />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Tamamla: kitap' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.completedAt).toBeDefined())
    const el = await screen.findByText('kitap')
    expect(el).toHaveStyle({ textDecoration: 'line-through' })
    expect(el.closest('details')).not.toBeNull()
  })

  it('etiket süzgeci', async () => {
    const [iş] = await ensureTags(['iş'])
    await createTask({ title: 'rapor', tagIds: [iş] })
    await createTask({ title: 'market' })
    render(<TasksTab />)
    await screen.findByText('market')
    await userEvent.click(screen.getByRole('button', { name: '#iş' }))
    expect(screen.getByText('rapor')).toBeInTheDocument()
    expect(screen.queryByText('market')).not.toBeInTheDocument()
  })

  it('tamamlanan tekrarsız görevin kutusu kaldırılırsa completedAt silinir', async () => {
    const t = await createTask({ title: 'bitti', date: today, completedAt: Date.now() })
    render(<TasksTab />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Tamamla: bitti' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.completedAt).toBeUndefined())
  })
})
