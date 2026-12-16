import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask } from '../../db/repo'
import { TaskDetailCard } from './TaskDetailCard'
import { UndoToast } from './UndoToast'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear()])
})

describe('TaskDetailCard', () => {
  it('başlık, tarih ve saati kaydeder', async () => {
    const t = await createTask({ title: 'eski', date: '2026-12-20' })
    render(<TaskDetailCard taskId={t.id} />)
    const title = await screen.findByLabelText('Başlık')
    await userEvent.clear(title)
    await userEvent.type(title, 'yeni')
    await userEvent.type(screen.getByLabelText('Başlangıç'), '09:30')
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(async () => {
      const got = await db.tasks.get(t.id)
      expect(got?.title).toBe('yeni')
      expect(got?.start).toBe('09:30')
    })
  })

  it('Sil görevi kaldırır, Geri al geri getirir', async () => {
    const t = await createTask({ title: 'silinecek', date: '2026-12-20' })
    render(<><TaskDetailCard taskId={t.id} /><UndoToast /></>)
    await userEvent.click(await screen.findByRole('button', { name: 'Sil' }))
    await waitFor(async () => expect(await db.tasks.get(t.id)).toBeUndefined())
    await userEvent.click(await screen.findByRole('button', { name: 'Geri al' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.title).toBe('silinecek'))
  })

  it('tekrarlı görevde tarih değişince kapsam sorar; Bundan sonrakiler iki kayıt üretir', async () => {
    const t = await createTask({ title: 'Spor', date: '2026-12-14', recurrence: { freq: 'daily', end: { type: 'never' } } })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-16" />)
    const date = await screen.findByLabelText('Tarih')
    await userEvent.clear(date)
    await userEvent.type(date, '2026-12-17')
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    const dlg = await screen.findByRole('dialog')
    expect(dlg).toHaveTextContent('Sadece bu')
    expect(dlg).toHaveTextContent('Hepsi')
    await userEvent.click(screen.getByRole('button', { name: 'Bundan sonrakiler' }))
    await waitFor(async () => {
      const all = await db.tasks.toArray()
      expect(all).toHaveLength(2)
      expect(all.find((x) => x.id === t.id)?.recurrence?.end).toEqual({ type: 'until', date: '2026-12-15' })
      expect(all.find((x) => x.id !== t.id)?.date).toBe('2026-12-17')
    })
  })

  it('hatırlatma ekler (özel dakika) ve alt görev ekleyip işaretler', async () => {
    const t = await createTask({ title: 'x', date: '2026-12-20' })
    render(<TaskDetailCard taskId={t.id} />)
    await userEvent.click(await screen.findByRole('button', { name: '+ ekle' }))
    await userEvent.click(screen.getByRole('menuitem', { name: '1 saat önce' }))
    await userEvent.click(screen.getByRole('button', { name: '+ ekle' }))
    await userEvent.type(screen.getByLabelText('Özel (dakika)'), '45')
    await userEvent.click(screen.getByRole('button', { name: 'Özel ekle' }))
    await userEvent.type(screen.getByLabelText('Yeni alt görev'), 'bir{Enter}')
    await userEvent.click(screen.getByRole('checkbox', { name: 'bir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(async () => {
      const got = await db.tasks.get(t.id)
      expect(got?.reminders).toEqual([45, 60])
      expect(got?.subtasks[0]).toMatchObject({ title: 'bir', done: true })
    })
  })

  const weekly = { freq: 'weekly' as const, byWeekday: [2], end: { type: 'never' as const } }

  it('tekrarlı görevde sadece not değişince seri başlangıcı değişmez', async () => {
    const t = await createTask({ title: 'Haftalık', date: '2026-12-01', recurrence: weekly })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-22" />)
    await userEvent.type(await screen.findByLabelText('Not'), 'merhaba')
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.note).toBe('merhaba'))
    expect((await db.tasks.get(t.id))?.date).toBe('2026-12-01')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Hepsi: seri tarihi aynı gün farkı kadar kayar', async () => {
    const t = await createTask({ title: 'Haftalık', date: '2026-12-01', recurrence: weekly })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-22" />)
    const date = await screen.findByLabelText('Tarih')
    await userEvent.clear(date)
    await userEvent.type(date, '2026-12-23')
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Hepsi' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.date).toBe('2026-12-02'))
    expect(await db.tasks.count()).toBe(1)
  })

  it('Sadece bu: orijinal örneği atlar, yeni tarihte tekrarsız görev oluşur', async () => {
    const t = await createTask({ title: 'Haftalık', date: '2026-12-01', recurrence: weekly })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-22" />)
    const date = await screen.findByLabelText('Tarih')
    await userEvent.clear(date)
    await userEvent.type(date, '2026-12-23')
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sadece bu' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(2))
    const all = await db.tasks.toArray()
    expect(all.find((x) => x.id === t.id)?.skipped).toContain('2026-12-22')
    const single = all.find((x) => x.id !== t.id)
    expect(single?.date).toBe('2026-12-23')
    expect(single?.recurrence).toBeUndefined()
  })

  it('tekrarlı görevde tarih temizlenemez', async () => {
    const t = await createTask({ title: 'Haftalık', date: '2026-12-01', recurrence: weekly })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-22" />)
    await userEvent.clear(await screen.findByLabelText('Tarih'))
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('tarih gerekli')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await db.tasks.get(t.id))?.date).toBe('2026-12-01')
  })

  const changeDate = async (to: string) => {
    const date = await screen.findByLabelText('Tarih')
    await userEvent.clear(date)
    await userEvent.type(date, to)
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
  }

  it('Hepsi: tamamlanan, atlanan ve UNTIL da kayar', async () => {
    const t = await createTask({
      title: 'Günlük', date: '2026-12-10', recurrence: { freq: 'daily', end: { type: 'until', date: '2026-12-30' } },
      completions: ['2026-12-11'], skipped: ['2026-12-12'],
    })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-16" />)
    await changeDate('2026-12-18')
    await userEvent.click(await screen.findByRole('button', { name: 'Hepsi' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.date).toBe('2026-12-12'))
    const got = await db.tasks.get(t.id)
    expect(got?.completions).toEqual(['2026-12-13'])
    expect(got?.skipped).toEqual(['2026-12-14'])
    expect(got?.recurrence?.end).toEqual({ type: 'until', date: '2027-01-01' })
  })

  it('Bundan sonrakiler ilk örnekte: ikinci seri oluşmaz, yerinde uygulanır', async () => {
    const t = await createTask({ title: 'Spor', date: '2026-12-14', recurrence: { freq: 'daily', end: { type: 'never' } } })
    render(<TaskDetailCard taskId={t.id} occDate="2026-12-14" />)
    const title = await screen.findByLabelText('Başlık')
    await userEvent.clear(title)
    await userEvent.type(title, 'Koşu')
    await changeDate('2026-12-15')
    await userEvent.click(await screen.findByRole('button', { name: 'Bundan sonrakiler' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.title).toBe('Koşu'))
    expect(await db.tasks.count()).toBe(1)
    expect((await db.tasks.get(t.id))?.date).toBe('2026-12-15')
  })

  it('özel hatırlatma dakikası yuvarlanır', async () => {
    const t = await createTask({ title: 'x', date: '2026-12-20' })
    render(<TaskDetailCard taskId={t.id} />)
    await userEvent.click(await screen.findByRole('button', { name: '+ ekle' }))
    await userEvent.type(screen.getByLabelText('Özel (dakika)'), '2.6')
    await userEvent.click(screen.getByRole('button', { name: 'Özel ekle' }))
    await userEvent.click(screen.getByRole('button', { name: '+ ekle' }))
    await userEvent.type(screen.getByLabelText('Özel (dakika)'), '0.7')
    await userEvent.click(screen.getByRole('button', { name: 'Özel ekle' }))
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.reminders).toEqual([1, 3]))
  })

  describe('tekrarlı görevi silme', () => {
    const daily = { freq: 'daily' as const, end: { type: 'never' as const } }
    const setup = async () => {
      const t = await createTask({ title: 'Ders', date: '2026-12-10', recurrence: daily })
      render(<><TaskDetailCard taskId={t.id} occDate="2026-12-16" /><UndoToast /></>)
      await userEvent.click(await screen.findByRole('button', { name: 'Sil' }))
      expect(await screen.findByRole('dialog')).toHaveTextContent('silinsin')
      return t
    }
    it('Sadece bu: örnek atlanır, Geri al geri getirir', async () => {
      const t = await setup()
      await userEvent.click(screen.getByRole('button', { name: 'Sadece bu' }))
      await waitFor(async () => expect((await db.tasks.get(t.id))?.skipped).toEqual(['2026-12-16']))
      await userEvent.click(await screen.findByRole('button', { name: 'Geri al' }))
      await waitFor(async () => expect((await db.tasks.get(t.id))?.skipped).toEqual([]))
    })
    it('Bundan sonrakiler: seri bir gün önce biter', async () => {
      const t = await setup()
      await userEvent.click(screen.getByRole('button', { name: 'Bundan sonrakiler' }))
      await waitFor(async () => expect((await db.tasks.get(t.id))?.recurrence?.end).toEqual({ type: 'until', date: '2026-12-15' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Geri al' }))
      await waitFor(async () => expect((await db.tasks.get(t.id))?.recurrence?.end).toEqual({ type: 'never' }))
    })
    it('Hepsi: görev silinir; Vazgeç hiçbir şey yapmaz', async () => {
      const t = await setup()
      await userEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(await db.tasks.get(t.id)).toBeDefined()
      await userEvent.click(screen.getByRole('button', { name: 'Sil' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Hepsi' }))
      await waitFor(async () => expect(await db.tasks.get(t.id)).toBeUndefined())
      expect(await screen.findByText('Görev silindi')).toBeInTheDocument()
    })
  })
})
