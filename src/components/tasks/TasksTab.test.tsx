import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask, ensureTags } from '../../db/repo'
import { addDays, toLocalDate } from '../../lib/dates'
import { TasksTab } from './TasksTab'

const today = toLocalDate(new Date())

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear(), db.reminderLog.clear()])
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

  it('ayrılmış tekrar örneği Bugün\'de bir kez görünür', async () => {
    await createTask({ title: 'Yoga', date: today, recurrence: { freq: 'daily', end: { type: 'never' } }, skipped: [today] })
    await createTask({ title: 'Yoga', date: today })
    render(<TasksTab />)
    const sec = await screen.findByRole('region', { name: 'Bugün' })
    expect(within(sec).getAllByText('Yoga')).toHaveLength(1)
  })

  it('atlanmış örneğin kaçırılan hatırlatması KAÇIRILANLAR\'da görünmez', async () => {
    const y = addDays(today, -1)
    const t = await createTask({ title: 'Ders', date: y, recurrence: { freq: 'daily', end: { type: 'never' } }, skipped: [y], reminders: [10] })
    const u = await createTask({ title: 'Toplantı', date: y, reminders: [10] })
    await db.reminderLog.bulkAdd([
      { key: `${t.id}|${y}|10`, firedAt: 1, missed: true },
      { key: `${u.id}|${y}|10`, firedAt: 1, missed: true },
    ])
    render(<TasksTab />)
    const sec = await screen.findByRole('region', { name: 'KAÇIRILANLAR' })
    expect(within(sec).getAllByRole('listitem')).toHaveLength(1)
    expect(within(sec).getByText(/Toplantı/)).toBeInTheDocument()
  })

  it('öncelik süzgeci', async () => {
    await createTask({ title: 'acil', priority: 1 })
    await createTask({ title: 'normal', priority: 2 })
    await createTask({ title: 'sıradan' })
    render(<TasksTab />)
    await screen.findByText('sıradan')
    const group = screen.getByRole('group', { name: 'Öncelik süzgeci' })
    await userEvent.click(within(group).getByRole('button', { name: 'Yüksek' }))
    expect(screen.getByText('acil')).toBeInTheDocument()
    expect(screen.queryByText('normal')).not.toBeInTheDocument()
    expect(screen.queryByText('sıradan')).not.toBeInTheDocument()
    await userEvent.click(within(group).getByRole('button', { name: 'Orta' }))
    expect(screen.getByText('normal')).toBeInTheDocument()
    expect(screen.queryByText('acil')).not.toBeInTheDocument()
    await userEvent.click(within(group).getByRole('button', { name: 'Tümü' }))
    expect(screen.getByText('sıradan')).toBeInTheDocument()
  })
})
