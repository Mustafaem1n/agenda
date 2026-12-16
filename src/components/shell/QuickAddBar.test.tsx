import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { db } from '../../db/db'
import * as repo from '../../db/repo'
import { QuickAddBar } from './QuickAddBar'

afterEach(() => vi.restoreAllMocks())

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

  it('hızlı art arda Enter yalnızca bir kayıt oluşturur', async () => {
    render(<QuickAddBar />)
    const input = screen.getByLabelText('Hızlı ekle')
    await userEvent.type(input, 'tek kayıt')
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(input).toHaveValue(''))
    expect(await db.tasks.count()).toBe(1)
  })

  it('IME bileşimi sırasında Enter yok sayılır', async () => {
    render(<QuickAddBar />)
    const input = screen.getByLabelText('Hızlı ekle')
    await userEvent.type(input, 'yazıyorum')
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(await db.tasks.count()).toBe(0)
    expect(input).toHaveValue('yazıyorum')
  })

  it('kayıt hatasında metni korur ve hata gösterir', async () => {
    vi.spyOn(repo, 'createTask').mockRejectedValue(new Error('x'))
    render(<QuickAddBar />)
    const input = screen.getByLabelText('Hızlı ekle')
    await userEvent.type(input, 'görev{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Kaydedilemedi, tekrar dene.')
    expect(input).toHaveValue('görev')
  })
})
