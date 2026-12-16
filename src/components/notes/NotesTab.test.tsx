import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createNote, createTask } from '../../db/repo'
import { useUI } from '../../state/ui'
import { NoteEditor } from './NoteEditor'
import { NotesTab } from './NotesTab'

const doc = (...content: object[]) => ({ type: 'doc', content })
const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })

beforeEach(async () => {
  await Promise.all([db.notes.clear(), db.tasks.clear(), db.tags.clear()])
  useUI.setState({ selectedNoteId: undefined, tab: 'notes' })
})

function Both() {
  const id = useUI((s) => s.selectedNoteId)
  return <><NotesTab />{id && <NoteEditor noteId={id} />}</>
}

describe('NotesTab', () => {
  it('sabit not en üstte ve kırmızı kenarlı', async () => {
    await createNote({ title: 'Eski', updatedAt: 1 } as never)
    await createNote({ title: 'Sabitim', pinned: true })
    await createNote({ title: 'Yeni' })
    render(<NotesTab />)
    await screen.findByText('Sabitim')
    const cards = screen.getAllByRole('button').filter((b) => b.classList.contains('note-card'))
    expect(cards[0]).toHaveTextContent('Sabitim')
    expect(cards[0]).toHaveClass('note-card-pinned')
    expect(cards[1]).not.toHaveClass('note-card-pinned')
  })

  it('Liste süzgeci yalnız liste notlarını gösterir; N/M sayılır', async () => {
    await createNote({ title: 'Market', kind: 'list', content: doc({ type: 'taskList', content: [
      { type: 'taskItem', attrs: { checked: true }, content: [para('süt')] },
      { type: 'taskItem', attrs: { checked: false }, content: [para('ekmek')] },
    ] }) })
    await createNote({ title: 'Serbest' })
    render(<NotesTab />)
    await userEvent.click(await screen.findByRole('button', { name: 'Liste' }))
    expect(screen.getByText('Market')).toBeInTheDocument()
    expect(screen.queryByText('Serbest')).not.toBeInTheDocument()
    expect(screen.getByText(/1\/2/)).toBeInTheDocument()
  })

  it('yeni not oluşturur, yazılanı 800 ms sonra kaydeder ve durum satırını gösterir', async () => {
    const user = userEvent.setup()
    render(<Both />)
    await user.click(await screen.findByRole('button', { name: '+ Yeni not' }))
    const title = await screen.findByLabelText('Not başlığı')
    expect(title).toHaveValue('Yeni not')
    await user.clear(title)
    await user.type(title, 'Fikirler')
    const body = await screen.findByLabelText('Not içeriği')
    await user.click(body)
    await user.keyboard('merhaba')
    await waitFor(async () => {
      const n = (await db.notes.toArray())[0]
      expect(n.title).toBe('Fikirler')
      expect(JSON.stringify(n.content)).toContain('merhaba')
    }, { timeout: 3000 })
    expect(await screen.findByText(/^Otomatik kaydedildi · \d\d:\d\d$/)).toBeInTheDocument()
  })

  it('başlık değişince bağlantı yeni adı gösterir; silinmiş hedef soluk', async () => {
    const target = await createNote({ title: 'Eski ad' })
    const task = await createTask({ title: 'Rapor' })
    const holder = await createNote({ title: 'Tutan', content: doc({ type: 'paragraph', content: [
      { type: 'noteLink', attrs: { id: target.id } },
      { type: 'text', text: ' ' },
      { type: 'taskLink', attrs: { id: task.id } },
      { type: 'text', text: ' ' },
      { type: 'noteLink', attrs: { id: 'yok' } },
    ] }) })
    render(<NoteEditor noteId={holder.id} />)
    const ed = await screen.findByLabelText('Not içeriği')
    await within(ed).findByText('[[Eski ad]]', {}, { timeout: 4000 })
    expect(within(ed).getByText('@Rapor')).toBeInTheDocument()
    expect(await within(ed).findByText('(silinmiş)', {}, { timeout: 4000 })).toBeInTheDocument()
    await db.notes.update(target.id, { title: 'Yeni ad' })
    expect(await within(ed).findByText('[[Yeni ad]]', {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it('bağlantıya tıklayınca hedef not seçilir', async () => {
    const target = await createNote({ title: 'Hedef' })
    const holder = await createNote({ title: 'Tutan', content: doc({ type: 'paragraph', content: [{ type: 'noteLink', attrs: { id: target.id } }] }) })
    useUI.setState({ tab: 'calendar' })
    render(<NoteEditor noteId={holder.id} />)
    await userEvent.click(await screen.findByText('[[Hedef]]'))
    expect(useUI.getState().selectedNoteId).toBe(target.id)
    expect(useUI.getState().tab).toBe('notes')
  })

  it('"[[" öneri listesini açar, Enter ile bağlantı ekler', async () => {
    const user = userEvent.setup()
    await createNote({ title: 'Fikirler' })
    const holder = await createNote({ title: 'Tutan' })
    render(<NoteEditor noteId={holder.id} />)
    await user.click(await screen.findByLabelText('Not içeriği'))
    await user.keyboard('[[[[Fik')
    expect(await screen.findByRole('option', { name: 'Fikirler' }, { timeout: 4000 })).toBeInTheDocument()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByLabelText('Not içeriği')).toHaveTextContent('[[Fikirler]]'))
    await waitFor(async () => expect(JSON.stringify((await db.notes.get(holder.id))?.content)).toContain('noteLink'), { timeout: 3000 })
  })

  it('notu siler ve geri alınabilir', async () => {
    const n = await createNote({ title: 'Silinecek' })
    useUI.setState({ selectedNoteId: n.id })
    render(<Both />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sil' }))
    await waitFor(async () => expect(await db.notes.get(n.id)).toBeUndefined())
    const { useUndo } = await import('../tasks/UndoToast')
    await useUndo.getState().current?.undo?.()
    expect((await db.notes.get(n.id))?.title).toBe('Silinecek')
  })

  it('etiket ekleyince süzgeç çipi çıkar ve yalnız o notu gösterir', async () => {
    const user = userEvent.setup()
    const a = await createNote({ title: 'Etiketli' })
    await createNote({ title: 'Etiketsiz' })
    useUI.setState({ selectedNoteId: a.id })
    render(<Both />)
    await user.type(await screen.findByLabelText('Etiket ekle'), 'ev{Enter}')
    const chip = await screen.findByRole('button', { name: '#ev' })
    await user.click(chip)
    await waitFor(() => expect(screen.queryByText('Etiketsiz')).not.toBeInTheDocument())
    expect(screen.getAllByText('Etiketli').length).toBeGreaterThan(0)
  })

  it('debounce sırasında not değişirse yazı yalnız ilk nota gider', async () => {
    const user = userEvent.setup()
    const a = await createNote({ title: 'A' })
    const b = await createNote({ title: 'B' })
    const { rerender } = render(<NoteEditor noteId={a.id} />)
    await user.click(await screen.findByLabelText('Not içeriği'))
    await user.keyboard('sadece-a')
    rerender(<NoteEditor noteId={b.id} />)
    await waitFor(async () => expect(JSON.stringify((await db.notes.get(a.id))?.content)).toContain('sadece-a'), { timeout: 3000 })
    await screen.findByDisplayValue('B')
    expect((await db.notes.get(b.id))?.content).toEqual({ type: 'doc', content: [] })
  })

  it('unmount bekleyen yazıyı kaydeder', async () => {
    const user = userEvent.setup()
    const a = await createNote({ title: 'A' })
    const { unmount } = render(<NoteEditor noteId={a.id} />)
    await user.click(await screen.findByLabelText('Not içeriği'))
    await user.keyboard('bekleyen')
    unmount()
    await waitFor(async () => expect(JSON.stringify((await db.notes.get(a.id))?.content)).toContain('bekleyen'), { timeout: 3000 })
  })

  describe('@ görev önerisi', () => {
    const setup = async () => {
      const user = userEvent.setup()
      await createTask({ title: 'Rapor taslağı' })
      const holder = await createNote({ title: 'Tutan' })
      render(<NoteEditor noteId={holder.id} />)
      await user.click(await screen.findByLabelText('Not içeriği'))
      return { user, ed: screen.getByLabelText('Not içeriği') }
    }
    it('@Rap listeyi açar, Enter taskLink ekler', async () => {
      const { user, ed } = await setup()
      await user.keyboard('@Rap')
      expect(await screen.findByRole('option', { name: 'Rapor taslağı' }, { timeout: 4000 })).toBeInTheDocument()
      await user.keyboard('{Enter}')
      await waitFor(() => expect(ed).toHaveTextContent('@Rapor taslağı'), { timeout: 4000 })
    })
    it('a@b.com listeyi açmaz', async () => {
      const { user } = await setup()
      await user.keyboard('a@b.com')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
    it('"foo @ " + Enter bağlantı eklemez', async () => {
      const { user, ed } = await setup()
      await user.keyboard('foo @ {Enter}')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(ed.querySelector('[data-link-kind]')).toBeNull()
    })
    it('Esc listeyi kapatır', async () => {
      const { user } = await setup()
      await user.keyboard('@Rap')
      await screen.findByRole('listbox', {}, { timeout: 4000 })
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
  })

  it('günlük not bağlantısı ve kartı uzun tarih başlığını gösterir', async () => {
    const d = await createNote({ title: '2026-12-16', kind: 'daily', dailyDate: '2026-12-16' })
    render(<NotesTab />)
    expect(await screen.findByText(/16 Aralık 2026/)).toBeInTheDocument()
    expect(d.title).toBe('2026-12-16')
  })
})
