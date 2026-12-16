import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask, ensureTags } from '../../db/repo'
import { useUI } from '../../state/ui'
import { CalendarTab } from './CalendarTab'
import { DayPage } from './DayPage'
import { MonthView } from './MonthView'
import type { Task } from '../../db/types'
import { occurrences } from '../../lib/recurrence'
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
    expect(await screen.findByRole('grid', { name: 'Saat çizelgesi' })).toBeInTheDocument()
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
    const c = await createTask({ title: 'c', date: '2026-12-10', recurrence: { ...rec, end: { type: 'until', date: '2026-12-30' } }, completions: ['2026-12-11'], skipped: ['2026-12-12'] })
    await moveTaskToDate(c, '2026-12-16', '2026-12-18', async () => 'all')
    const c2 = await db.tasks.get(c.id)
    expect(c2?.date).toBe('2026-12-12')
    expect(c2?.recurrence?.end).toEqual({ type: 'until', date: '2027-01-01' })
    expect(c2?.completions).toEqual(['2026-12-13'])
    expect(c2?.skipped).toEqual(['2026-12-14'])
    const d = await createTask({ title: 'd', date: '2026-12-10', recurrence: rec })
    await moveTaskToDate(d, '2026-12-16', '2026-12-18', async () => null)
    expect((await db.tasks.get(d.id))?.date).toBe('2026-12-10')
  })
})

describe('following semantiği', () => {
  const wk = { freq: 'weekly' as const, byWeekday: [2], end: { type: 'never' as const } }
  const hits = (t: Task | undefined) => occurrences(t!, '2026-12-01', '2027-01-31').filter((d) => !t!.skipped.includes(d))
  it('ileri: Sal -> Per', async () => {
    const t = await createTask({ title: 'w', date: '2026-12-01', recurrence: wk })
    await moveTaskToDate(t, '2026-12-22', '2026-12-24', async () => 'following')
    const orig = await db.tasks.get(t.id)
    expect(orig?.recurrence?.end).toEqual({ type: 'until', date: '2026-12-21' })
    const next = (await db.tasks.toArray()).find((x) => x.id !== t.id)
    const jan = occurrences(next!, '2027-01-01', '2027-01-31')
    expect(jan.length).toBeGreaterThan(0)
    for (const d of jan) expect(new Date(d + 'T00:00:00').getDay()).toBe(4)
  })
  it('geri: çakışma yok', async () => {
    const t = await createTask({ title: 'w', date: '2026-12-01', recurrence: wk })
    await moveTaskToDate(t, '2026-12-22', '2026-12-18', async () => 'following')
    const orig = await db.tasks.get(t.id)
    expect(orig?.recurrence?.end).toEqual({ type: 'until', date: '2026-12-17' })
    const next = (await db.tasks.toArray()).find((x) => x.id !== t.id)
    const a = hits(orig), b = new Set(hits(next))
    expect(a.filter((d) => b.has(d))).toEqual([])
  })
})

describe('seri kaydırma tutarlılığı', () => {
  const daily = { freq: 'daily' as const, end: { type: 'never' as const } }
  it('bundan sonrakiler ilk örnekte: yerinde kayar, boş seri kalmaz', async () => {
    const t = await createTask({ title: 'ilk', date: '2026-12-10', recurrence: daily, completions: ['2026-12-11'] })
    await moveTaskToDate(t, '2026-12-10', '2026-12-12', async () => 'following')
    expect(await db.tasks.count()).toBe(1)
    const got = await db.tasks.get(t.id)
    expect(got?.date).toBe('2026-12-12')
    expect(got?.recurrence?.end).toEqual({ type: 'never' })
    expect(got?.completions).toEqual(['2026-12-13'])
  })
  it('bundan sonrakiler: yeni seriye geçen tamamlananlar birlikte kayar', async () => {
    const t = await createTask({ title: 'k', date: '2026-12-10', recurrence: daily, completions: ['2026-12-11', '2026-12-16', '2026-12-17'] })
    await moveTaskToDate(t, '2026-12-16', '2026-12-18', async () => 'following')
    const next = (await db.tasks.toArray()).find((x) => x.id !== t.id)
    expect(next?.completions).toEqual(['2026-12-18', '2026-12-19'])
    expect((await db.tasks.get(t.id))?.completions).toEqual(['2026-12-11', '2026-12-16', '2026-12-17'])
  })
  it('hepsi: haftalık seride gün de kayar', async () => {
    const t = await createTask({ title: 'w', date: '2026-12-01', recurrence: { freq: 'weekly', byWeekday: [2], end: { type: 'never' } } })
    await moveTaskToDate(t, '2026-12-22', '2026-12-24', async () => 'all')
    const got = await db.tasks.get(t.id)
    expect(got?.date).toBe('2026-12-03')
    expect(got?.recurrence?.byWeekday).toEqual([4])
  })
})

describe('DayPage günlük not', () => {
  it('gün değişince not sızmaz', async () => {
    await db.notes.add({ id: 'n1', title: 'x', kind: 'daily', dailyDate: '2026-12-16', pinned: false, tagIds: [], content: toDocT('A notu'), createdAt: 1, updatedAt: 1 })
    const { rerender } = render(<DayPage date="2026-12-16" />)
    await waitFor(() => expect(screen.getByLabelText('Günlük not')).toHaveTextContent('A notu'))
    rerender(<DayPage date="2026-12-17" />)
    await waitFor(() => expect(screen.getByLabelText('Günlük not')).not.toHaveTextContent('A notu'))
    rerender(<DayPage date="2026-12-16" />)
    await waitFor(() => expect(screen.getByLabelText('Günlük not')).toHaveTextContent('A notu'))
  })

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

const toDocT = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
