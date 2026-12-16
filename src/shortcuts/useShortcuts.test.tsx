import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../db/db'
import { createTask } from '../db/repo'
import { QuickAddBar } from '../components/shell/QuickAddBar'
import { ShortcutCard } from '../components/shortcuts/ShortcutCard'
import { UndoToast, useUndo } from '../components/tasks/UndoToast'
import { ScopeDialog, ScopeHost } from '../components/tasks/ScopeDialog'
import { toLocalDate } from '../lib/dates'
import { useUI } from '../state/ui'
import { quickAddSyntax, shortcuts } from './registry'
import { useShortcuts } from './useShortcuts'

function Harness() {
  useShortcuts()
  const overlay = useUI((s) => s.overlay)
  return (
    <>
      <QuickAddBar />
      <div contentEditable suppressContentEditableWarning data-testid="editor" tabIndex={0} />
      <UndoToast />
      <ScopeHost />
      {overlay === 'shortcuts' && <ShortcutCard />}
      {overlay === 'palette' && <div data-testid="palette-open" />}
    </>
  )
}

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.notes.clear(), db.tags.clear()])
  useUI.setState({ quickAddFocusNonce: 0, tab: 'calendar', overlay: undefined, selectedTaskId: undefined, selectedOccDate: undefined, selectedDate: '2000-01-01' })
  useUndo.getState().clear()
})

describe('kısayollar', () => {
  it('N hızlı eklemeyi odaklar, 2 görevler sekmesi, T bugün', async () => {
    render(<Harness />)
    await userEvent.keyboard('n')
    expect(screen.getByLabelText('Hızlı ekle')).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard('2')
    expect(useUI.getState().tab).toBe('tasks')
    await userEvent.keyboard('t')
    expect(useUI.getState().selectedDate).toBe(toLocalDate(new Date()))
  })

  it('? kartı açar, Esc kapatır', async () => {
    render(<Harness />)
    await userEvent.keyboard('?')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Ctrl+K ve Meta+K paleti açar, input içindeyken de', async () => {
    render(<Harness />)
    await userEvent.keyboard('{Control>}k{/Control}')
    expect(useUI.getState().overlay).toBe('palette')
    useUI.getState().setOverlay(undefined)
    await userEvent.click(screen.getByLabelText('Hızlı ekle'))
    await userEvent.keyboard('{Meta>}k{/Meta}')
    expect(useUI.getState().overlay).toBe('palette')
  })

  it('input ve contenteditable odaktayken tek tuşlar çalışmaz', async () => {
    const t = await createTask({ title: 'x', date: '2030-01-01' })
    useUI.getState().selectTask(t.id, '2030-01-01')
    render(<Harness />)
    const input = screen.getByLabelText('Hızlı ekle')
    await userEvent.click(input)
    await userEvent.keyboard('nt {Delete}')
    expect(input).toHaveValue('nt ')
    expect(useUI.getState().selectedDate).toBe('2000-01-01')
    await userEvent.click(screen.getByTestId('editor'))
    await userEvent.keyboard('nt {Delete}')
    expect(useUI.getState().selectedDate).toBe('2000-01-01')
    expect(await db.tasks.count()).toBe(1)
    expect(useUndo.getState().current).toBeUndefined()
  })

  it('seçili görevde Space tamamlar, Delete siler ve geri alma çıkar', async () => {
    const t = await createTask({ title: 'sil beni', date: '2030-01-01' })
    useUI.getState().selectTask(t.id)
    render(<Harness />)
    await userEvent.keyboard(' ')
    await waitFor(async () => expect((await db.tasks.get(t.id))?.completedAt).toBeDefined())
    await userEvent.keyboard('{Delete}')
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
    expect(await screen.findByText('Görev silindi')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Geri al' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
  })

  it('Notlar sekmesinde Space/Delete görünmez görevi etkilemez', async () => {
    const t = await createTask({ title: 'gizli', date: '2030-01-01' })
    useUI.setState({ tab: 'notes', selectedTaskId: t.id })
    render(<Harness />)
    await userEvent.keyboard(' {Delete}{Backspace}')
    await new Promise((r) => setTimeout(r, 50))
    const after = await db.tasks.get(t.id)
    expect(after).toBeDefined()
    expect(after?.completedAt).toBeUndefined()
    expect(useUndo.getState().current).toBeUndefined()
  })

  it('Backspace seçili görevi siler ve geri alma çıkar', async () => {
    const t = await createTask({ title: 'sil', date: '2030-01-01' })
    useUI.getState().selectTask(t.id)
    render(<Harness />)
    await userEvent.keyboard('{Backspace}')
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
    expect(await screen.findByText('Görev silindi')).toBeInTheDocument()
  })

  it('E görevler sekmesine geçip başlık girişini odaklar', async () => {
    const t = await createTask({ title: 'düzenle', date: '2030-01-01' })
    useUI.setState({ tab: 'notes', selectedTaskId: t.id })
    render(<Harness />)
    const input = document.createElement('input')
    input.setAttribute('data-task-title', '')
    document.body.appendChild(input)
    await userEvent.keyboard('e')
    expect(useUI.getState().tab).toBe('tasks')
    await waitFor(() => expect(input).toHaveFocus())
    input.remove()
  })

  it('Esc önce overlay kapatır, seçimi korur; ikinci Esc seçimi temizler', async () => {
    useUI.setState({ overlay: 'shortcuts', selectedTaskId: 'abc' })
    render(<Harness />)
    await userEvent.keyboard('{Escape}')
    expect(useUI.getState().overlay).toBeUndefined()
    expect(useUI.getState().selectedTaskId).toBe('abc')
    await userEvent.keyboard('{Escape}')
    expect(useUI.getState().selectedTaskId).toBeUndefined()
  })

  it('Esc seçimi temizler', async () => {
    useUI.getState().selectTask('abc')
    render(<Harness />)
    await userEvent.keyboard('{Escape}')
    expect(useUI.getState().selectedTaskId).toBeUndefined()
  })
})

describe('tekrarlı görevde Delete', () => {
  const daily = { freq: 'daily' as const, end: { type: 'never' as const } }
  it('kapsam sorar; diyalog açıkken Delete yeniden çalışmaz; Sadece bu örneği atlar', async () => {
    const t = await createTask({ title: 'seri', date: '2030-01-01', recurrence: daily })
    useUI.getState().selectTask(t.id, '2030-01-03')
    render(<Harness />)
    await userEvent.keyboard('{Delete}')
    const dlg = await screen.findByRole('dialog', { name: 'Tekrarlı görevi sil' })
    await userEvent.keyboard('{Delete}{Backspace}')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(await db.tasks.get(t.id)).toBeDefined()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Sadece bu' }))
    await waitFor(async () => expect((await db.tasks.get(t.id))?.skipped).toEqual(['2030-01-03']))
    expect(await screen.findByText('Örnek silindi')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('Vazgeç hiçbir şey silmez', async () => {
    const t = await createTask({ title: 'seri', date: '2030-01-01', recurrence: daily })
    useUI.getState().selectTask(t.id, '2030-01-03')
    render(<Harness />)
    await userEvent.keyboard('{Delete}')
    await userEvent.click(await screen.findByRole('button', { name: 'Vazgeç' }))
    expect((await db.tasks.get(t.id))?.skipped).toEqual([])
  })
})

describe('açık diyalogda kısayollar', () => {
  it('kapsam diyaloğu açıkken Delete görevi silmez', async () => {
    const t = await createTask({ title: 'tek', date: '2030-01-01' })
    useUI.getState().selectTask(t.id)
    render(<><Harness /><ScopeDialog onChoose={() => {}} onCancel={() => {}} /></>)
    await userEvent.keyboard('{Delete}2')
    await new Promise((r) => setTimeout(r, 50))
    expect(await db.tasks.get(t.id)).toBeDefined()
    expect(useUI.getState().tab).toBe('calendar')
  })
})

describe('hata bildirimi', () => {
  it('geri alma işlevi verilmezse Geri al düğmesi gösterilmez', async () => {
    render(<UndoToast />)
    act(() => useUndo.getState().push('Silinemedi'))
    expect(await screen.findByText('Silinemedi')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
  })
})

describe('ShortcutCard', () => {
  it('shortcuts ve quickAddSyntax kadar satır içerir', () => {
    render(<ShortcutCard inline />)
    expect(screen.getAllByRole('row')).toHaveLength(shortcuts.length + quickAddSyntax.length)
    expect(shortcuts).toHaveLength(11)
  })
})
