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
    await userEvent.type(screen.getByLabelText('Yeni alt görev'), 'bir{Enter}')
    await userEvent.click(screen.getByRole('checkbox', { name: 'bir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(async () => {
      const got = await db.tasks.get(t.id)
      expect(got?.reminders).toEqual([60])
      expect(got?.subtasks[0]).toMatchObject({ title: 'bir', done: true })
    })
  })
})
