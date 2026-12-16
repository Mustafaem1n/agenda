import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { QuickAddBar } from './QuickAddBar'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.notes.clear(), db.tags.clear()])
})

describe('QuickAddBar', () => {
  it('yazarken "Anladığım:" altında çipleri gösterir', async () => {
    render(<QuickAddBar />)
    await userEvent.type(screen.getByLabelText('Hızlı ekle'), 'yarın 14:00 dişçi #sağlık')
    expect(screen.getByText('Anladığım:')).toBeInTheDocument()
    expect(screen.getByText(/📅/)).toBeInTheDocument()
    expect(screen.getByText(/14:00/)).toBeInTheDocument()
    expect(screen.getByText('#sağlık')).toBeInTheDocument()
  })

  it('Enter ile görev oluşturur ve girişi temizler', async () => {
    render(<QuickAddBar />)
    const input = screen.getByLabelText('Hızlı ekle')
    await userEvent.type(input, 'yarın 14:00 dişçi #sağlık{Enter}')
    await waitFor(async () => {
      const tasks = await db.tasks.toArray()
      expect(tasks.map((t) => t.title)).toContain('dişçi')
    })
    await waitFor(() => expect(input).toHaveValue(''))
    expect(await db.tags.count()).toBe(1)
  })

  it('N önekiyle not oluşturur', async () => {
    render(<QuickAddBar />)
    await userEvent.type(screen.getByLabelText('Hızlı ekle'), 'N fikir{Enter}')
    await waitFor(async () => {
      const notes = await db.notes.toArray()
      expect(notes).toHaveLength(1)
      expect(notes[0].title).toBe('fikir')
    })
    expect(await db.tasks.count()).toBe(0)
  })
})
