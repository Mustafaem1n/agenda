import { afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { db } from '../../db/db'
import { createTask } from '../../db/repo'
import { useUI } from '../../state/ui'
import { TimeGrid } from './TimeGrid'
import { handleSlotDrop, moveTaskToSlot } from './moveTask'

const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']
const col = (d: string) => document.querySelector(`.tg-col[data-date="${d}"]`) as HTMLElement
const never = async () => null

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear()])
  useUI.setState({ selectedDate: '2026-12-16', calView: 'week', selectedTaskId: undefined })
})

afterEach(() => { vi.useRealTimers() })

describe('TimeGrid', () => {
  it('gün sonuna yakın tıklama en az 15 dk görev üretir', async () => {
    render(<TimeGrid days={week} />)
    fireEvent.mouseDown(col('2026-12-16'), { button: 0, clientY: 48 * 24 - 1 })
    fireEvent.mouseUp(window, { clientY: 48 * 24 - 1 })
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    const t = (await db.tasks.toArray())[0]
    expect(t.start! < t.end!).toBe(true)
    expect(t.end).toBe('23:59')
    expect(t.start! <= '23:44').toBe(true)
  })

  it('bırakma: gün sonunda süre korunur', async () => {
    const a = await createTask({ title: 'A', date: '2026-12-14', start: '09:00', end: '10:00' })
    await handleSlotDrop({ taskId: a.id, occDate: '2026-12-14' }, '2026-12-14', '23:45', never)
    expect(await db.tasks.get(a.id)).toMatchObject({ start: '22:59', end: '23:59' })
    const b = await createTask({ title: 'B', date: '2026-12-14', start: '09:00', end: '11:00' })
    await handleSlotDrop({ taskId: b.id, occDate: '2026-12-14' }, '2026-12-14', '23:00', never)
    expect(await db.tasks.get(b.id)).toMatchObject({ start: '21:59', end: '23:59' })
  })

  it('bırakma: başka güne taşırken süre korunur', async () => {
    const a = await createTask({ title: 'A', date: '2026-12-14', start: '09:00', end: '10:30' })
    await handleSlotDrop({ taskId: a.id, occDate: '2026-12-14' }, '2026-12-17', '13:00', never)
    expect(await db.tasks.get(a.id)).toMatchObject({ date: '2026-12-17', start: '13:00', end: '14:30' })
  })

  it('alt tutamaç sürüklenince bitiş değişir', async () => {
    const a = await createTask({ title: 'A', date: '2026-12-16', start: '09:00', end: '10:00' })
    render(<TimeGrid days={week} />)
    const handle = await screen.findByTestId('resize-handle')
    fireEvent.pointerDown(handle, { clientY: 100, button: 0 })
    fireEvent.pointerMove(window, { clientY: 100 + 48 })
    fireEvent.pointerUp(window, { clientY: 100 + 48 })
    await waitFor(async () => expect((await db.tasks.get(a.id))?.end).toBe('11:00'))
  })

  it('07:00 satırına kaydırılmış açılır', () => {
    render(<TimeGrid days={week} showTray />)
    expect(screen.getByTestId('tg-scroll').scrollTop).toBe(336)
  })

  it('saatsiz görev tüm gün şeridinde, saatli görev kolonda', async () => {
    await createTask({ title: 'Gün boyu', date: '2026-12-15' })
    await createTask({ title: 'Toplantı', date: '2026-12-15', start: '10:00', end: '11:00' })
    render(<TimeGrid days={week} showTray />)
    const strip = await waitFor(() => within(document.querySelector('[data-allday="2026-12-15"]') as HTMLElement).getByText('Gün boyu'))
    expect(strip).toBeInTheDocument()
    expect(await within(col('2026-12-15')).findByText('Toplantı')).toBeInTheDocument()
    expect(within(col('2026-12-15')).queryByText('Gün boyu')).toBeNull()
  })

  it('tarihsiz görev tepsidedir; Salı 10:00 bırakma tarih/saat atar', async () => {
    const t = await createTask({ title: 'Tarihsiz iş' })
    render(<TimeGrid days={week} showTray />)
    await within(screen.getByLabelText('Tarihsiz görevler')).findByText('Tarihsiz iş')
    await handleSlotDrop({ taskId: t.id }, '2026-12-15', '10:00', never)
    const u = await db.tasks.get(t.id)
    expect([u?.date, u?.start, u?.end]).toEqual(['2026-12-15', '10:00', '11:00'])
  })

  it('boş alanda sürükleme 15 dk hizalı görev oluşturur ve kartı açar', async () => {
    render(<TimeGrid days={week} />)
    const c = col('2026-12-16')
    fireEvent.mouseDown(c, { button: 0, clientY: 48 * 9 })
    fireEvent.mouseMove(window, { clientY: 48 * 10 + 20 })
    fireEvent.mouseUp(window, { clientY: 48 * 10 + 20 })
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    const t = (await db.tasks.toArray())[0]
    expect([t.title, t.date, t.start, t.end]).toEqual(['Yeni görev', '2026-12-16', '09:00', '10:30'])
    await waitFor(() => expect(useUI.getState().selectedTaskId).toBe(t.id))
  })

  it('tek tıklama 60 dk görev oluşturur', async () => {
    render(<TimeGrid days={week} />)
    const c = col('2026-12-16')
    fireEvent.mouseDown(c, { button: 0, clientY: 48 * 14 })
    fireEvent.mouseUp(window, { clientY: 48 * 14 })
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    const t = (await db.tasks.toArray())[0]
    expect([t.start, t.end]).toEqual(['14:00', '15:00'])
  })

  it('"şu an" çizgisi yalnızca bugün sütununda (bugün = 16.12.2026)', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 11, 16, 9, 30))
    render(<TimeGrid days={week} />)
    expect(screen.getAllByTestId('now-line')).toHaveLength(1)
    expect(within(col('2026-12-16')).getByTestId('now-line').style.top).toBe(`${9.5 * 48}px`)
    vi.useRealTimers()
  })

  it('moveTaskToSlot: tekrarsız tarih+saat; tekrarlı "one" ayrık tek görev', async () => {
    const a = await createTask({ title: 'A', date: '2026-12-14', start: '09:00', end: '10:00' })
    await moveTaskToSlot(a, '2026-12-14', '2026-12-15', '11:00', '12:30', never)
    expect(await db.tasks.get(a.id)).toMatchObject({ date: '2026-12-15', start: '11:00', end: '12:30' })
    const r = await createTask({ title: 'R', date: '2026-12-14', start: '09:00', end: '10:00', recurrence: { freq: 'daily', end: { type: 'never' } } })
    await moveTaskToSlot(r, '2026-12-16', '2026-12-16', '09:00', '11:00', async () => 'one')
    const all = await db.tasks.toArray()
    const single = all.find((t) => t.title === 'R' && !t.recurrence)
    expect(single).toMatchObject({ date: '2026-12-16', start: '09:00', end: '11:00' })
    expect((await db.tasks.get(r.id))?.skipped).toEqual(['2026-12-16'])
  })
})
