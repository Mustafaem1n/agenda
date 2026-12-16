import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask } from '../../db/repo'
import { ReminderService } from './ReminderService'
import { TasksTab } from '../tasks/TasksTab'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.reminderLog.clear()])
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: new Date(2026, 11, 16, 19, 0) })
})
afterEach(() => vi.useRealTimers())

const advance = async (ms: number) => {
  for (let t = 0; t < ms; t += 30000) {
    await act(async () => {
      vi.setSystemTime(Date.now() + Math.min(30000, ms - t))
      vi.advanceTimersByTime(30000)
      await new Promise((r) => setTimeout(r, 15))
    })
  }
}

describe('ReminderService', () => {
  it('vadesi gelince toast, ertele, tekrar çıkar', async () => {
    await createTask({ title: 'Spor', date: '2026-12-16', start: '20:00', reminders: [30] })
    render(<ReminderService />)
    expect(screen.queryByText(/Spor —/)).toBeNull()
    await advance(31 * 60000)
    expect(await screen.findByText('⏰ Spor — 30 dk sonra (20:00)')).toBeInTheDocument()
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByText('10 dk ertele'))
    await waitFor(async () => expect((await db.reminderLog.toArray())[0].snoozedUntil).toBeDefined())
    expect(screen.queryByText(/Spor —/)).toBeNull()
    await advance(11 * 60000)
    expect(await screen.findByText(/Spor —/)).toBeInTheDocument()
  })

  it('Tamamlandı örneği tamamlar', async () => {
    const t = await createTask({ title: 'Spor', date: '2026-12-16', start: '19:30', reminders: [30] })
    render(<ReminderService />)
    await advance(1000)
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByText('Tamamlandı'))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.completedAt).toBeDefined())
  })

  it('açılıştan önceki vadeler toast değil KAÇIRILANLAR', async () => {
    await createTask({ title: 'Eski', date: '2026-12-16', start: '18:00', reminders: [30] })
    render(<><ReminderService /><TasksTab /></>)
    expect(await screen.findByText('KAÇIRILANLAR')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByText('Tümünü görüldü say'))
    await waitFor(() => expect(screen.queryByText('KAÇIRILANLAR')).toBeNull())
  })

  it('onaylanmamış toast yeniden açılışta KAÇIRILANLAR olur', async () => {
    await createTask({ title: 'Spor', date: '2026-12-16', start: '19:30', reminders: [30] })
    const first = render(<ReminderService />)
    await advance(1000)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    first.unmount()
    render(<><ReminderService /><TasksTab /></>)
    expect(await screen.findByText('KAÇIRILANLAR')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('en fazla 3 toast görünür', async () => {
    for (const n of ['A', 'B', 'C', 'D']) await createTask({ title: n, date: '2026-12-16', start: '19:30', reminders: [30] })
    render(<ReminderService />)
    await advance(1000)
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(3))
  })

  it('× seenAt yazar', async () => {
    await createTask({ title: 'Spor', date: '2026-12-16', start: '19:30', reminders: [30] })
    render(<ReminderService />)
    await advance(1000)
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByLabelText('Kapat'))
    await waitFor(async () => expect((await db.reminderLog.toArray())[0].seenAt).toBeDefined())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
