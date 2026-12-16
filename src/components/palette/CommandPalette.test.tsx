import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createNote, createTask } from '../../db/repo'
import { useUI } from '../../state/ui'
import { CommandPalette } from './CommandPalette'
import { registerCommands } from '../../shortcuts/registry'
import { UndoToast } from '../tasks/UndoToast'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.notes.clear()])
  useUI.setState({ tab: 'calendar', overlay: 'palette', selectedNoteId: undefined, selectedTaskId: undefined })
})

describe('CommandPalette', () => {
  it('gruplanmış sonuç gösterir, ↑↓ ve Enter ile çalıştırır', async () => {
    await createNote({ title: 'Market listesi' })
    await createTask({ title: 'Cumartesi markete git' })
    render(<CommandPalette />)
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
    const input = screen.getByLabelText('Ara')
    expect(input).toHaveFocus()
    await userEvent.type(input, 'mark')
    const notes = await screen.findByRole('group', { name: 'Notlar' })
    expect(within(notes).getByText('Market listesi')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Görevler' })).getByText('Cumartesi markete git')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Komutlar' })).getByText('+ "mark" adlı yeni not')).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Cumartesi markete git' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    const t = (await db.tasks.toArray())[0]
    expect(useUI.getState().selectedTaskId).toBe(t.id)
    expect(useUI.getState().tab).toBe('tasks')
    expect(useUI.getState().overlay).toBeUndefined()
  })

  it('yeni not komutu not oluşturur', async () => {
    render(<CommandPalette />)
    await userEvent.type(screen.getByLabelText('Ara'), 'fikir')
    await userEvent.click(await screen.findByText('+ "fikir" adlı yeni not'))
    await waitFor(async () => expect((await db.notes.toArray()).map((n) => n.title)).toContain('fikir'))
    expect(useUI.getState().tab).toBe('notes')
  })

  it('Esc kapatır', async () => {
    render(<CommandPalette />)
    await userEvent.keyboard('{Escape}')
    expect(useUI.getState().overlay).toBeUndefined()
  })

  it('komut başarısız olursa bildirim gösterir', async () => {
    registerCommands([{ id: 'test-fail', label: 'Bozuk komut', run: async () => { throw new Error('x') } }])
    render(<><CommandPalette /><UndoToast /></>)
    await userEvent.type(screen.getByLabelText('Ara'), 'Bozuk')
    await userEvent.click(await screen.findByText('Bozuk komut'))
    expect(await screen.findByText('İşlem başarısız')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
  })
})
