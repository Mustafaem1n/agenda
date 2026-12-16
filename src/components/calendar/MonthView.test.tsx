import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask, ensureTags } from '../../db/repo'
import { useUI } from '../../state/ui'
import { CalendarTab } from './CalendarTab'
import { DayPage } from './DayPage'
import { MonthView } from './MonthView'
import { handleDrop, moveTaskToDate } from './moveTask'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear(), db.notes.clear()])
  useUI.setState({ selectedDate: '2026-12-16', calView: 'month', selectedTaskId: undefined })
})

const cell = (d: string) => document.querySelector(`[data-date="${d}"]`) as HTMLElement

describe('MonthView', () => {
  it('Pazartesi başlar, 30 Kasım ilk hücre, hafta numaraları 49..53', async () => {
    render(<MonthView />)
    expect(cell('2026-11-30')).toBe(document.querySelector('[data-date]'))
    const wks = Array.from(document.querySelectorAll('.month-wk')).map((e) => e.textContent).slice(1)
    expect(wks).toEqual(['49', '50', '51', '52', '53'])
  })

  it('3 görev: 2 şerit ve "+1 daha"; bugün hücresi işaretli', async () => {
    const [tag] = await ensureTags(['iş'])
    for (const t of ['a', 'b', 'c']) await createTask({ title: t, date: '2026-12-16', tagIds: [tag] })
    render(<MonthView />)
    const c = cell('2026-12-16')
    await within(c).findByText('+1 daha')
    expect(within(c).getAllByRole('button').filter((b) => b.className === 'month-strip')).toHaveLength(2)
    expect(document.querySelectorAll('[data-today]')).toHaveLength(1)
  })

  it('1 Ocak hücresinde Yılbaşı', async () => {
    useUI.setState({ selectedDate: '2027-01-10' })
    render(<MonthView />)
    expect(within(cell('2027-01-01')).getByText('Yılbaşı')).toBeInTheDocument()
  })

  it('atlanan tekrar örneği gösterilmez', async () => {
    await createTask({ title: 'Spor', date: '2026-12-14', recurrence: { freq: 'daily', end: { type: 'never' } }, skipped: ['2026-12-15'] })
    render(<MonthView />)
    await within(cell('2026-12-14')).findByText('Spor')
    expect(within(cell('2026-12-15')).queryByText('Spor')).toBeNull()
  })

  it('güne tıklama seçili günü ve sağ sayfa başlığını değiştirir', async () => {
    const user = userEvent.setup()
    const Page = () => <><MonthView /><DayPage date={useUI((s) => s.selectedDate)} /></>
    render(<Page />)
    expect(screen.getByRole('heading', { name: 'Çarşamba 16 Aralık 2026' })).toBeInTheDocument()
    await user.click(cell('2026-12-18'))
    expect(useUI.getState().selectedDate).toBe('2026-12-18')
    expect(screen.getByRole('heading', { name: 'Cuma 18 Aralık 2026' })).toBeInTheDocument()
  })

  it('başlık ve düğmeler', async () => {
    const user = userEvent.setup()
    render(<CalendarTab />)
    expect(screen.getByRole('heading', { name: 'Aralık 2026' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sonraki' }))
    expect(screen.getByRole('heading', { name: 'Ocak 2027' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hafta' }))
    expect(screen.getByText('Hafta görünümü yakında')).toBeInTheDocument()
  })
})

describe('sürükle-bırak', () => {
  it('tekrarsız görev 18\'ine taşınır (onDragEnd verisi)', async () => {
    const t = await createTask({ title: 'x', date: '2026-12-16' })
    await handleDrop({ taskId: t.id, occDate: '2026-12-16' }, '2026-12-18', async () => null)
    expect((await db.tasks.get(t.id))?.date).toBe('2026-12-18')
  })

  it('tekrarlı: sadece bu / bundan sonrakiler / hepsi', async () => {
    const rec = { freq: 'daily' as const, end: { type: 'never' as const } }
    const a = await createTask({ title: 'a', date: '2026-12-10', recurrence: rec })
    await moveTaskToDate(a, '2026-12-16', '2026-12-18', async () => 'one')
    expect((await db.tasks.get(a.id))?.skipped).toContain('2026-12-16')
    expect(await db.tasks.where('date').equals('2026-12-18').count()).toBe(1)
    const b = await createTask({ title: 'b', date: '2026-12-10', recurrence: rec })
    await moveTaskToDate(b, '2026-12-16', '2026-12-18', async () => 'following')
    expect((await db.tasks.get(b.id))?.recurrence?.end).toEqual({ type: 'until', date: '2026-12-15' })
    const c = await createTask({ title: 'c', date: '2026-12-10', recurrence: rec })
    await moveTaskToDate(c, '2026-12-16', '2026-12-18', async () => 'all')
    expect((await db.tasks.get(c.id))?.date).toBe('2026-12-12')
    const d = await createTask({ title: 'd', date: '2026-12-10', recurrence: rec })
    await moveTaskToDate(d, '2026-12-16', '2026-12-18', async () => null)
    expect((await db.tasks.get(d.id))?.date).toBe('2026-12-10')
  })
})

describe('DayPage günlük not', () => {
  it('blur ile Tiptap JSON olarak kaydeder', async () => {
    const user = userEvent.setup()
    render(<DayPage date="2026-12-16" />)
    const ta = await screen.findByLabelText('Günlük not')
    await user.type(ta, 'merhaba')
    await user.tab()
    await waitFor(async () => {
      const n = await db.notes.where('dailyDate').equals('2026-12-16').first()
      expect(n?.content).toEqual({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'merhaba' }] }] })
    })
  })
})
