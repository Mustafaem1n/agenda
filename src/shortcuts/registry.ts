import { createNote } from '../db/repo'
import { db } from '../db/db'
import { toLocalDate } from '../lib/dates'
import { downloadBackup, downloadCalendar, downloadNotes, openImportPicker } from '../lib/backupActions'
import { toggleTask } from '../components/tasks/toggleTask'
import { useUndo } from '../components/tasks/UndoToast'
import { deleteWithScope, needsDeleteScope } from '../components/tasks/deleteTask'
import { DELETE_SCOPE_TEXT, useScopeAsk, type Scope } from '../components/tasks/ScopeDialog'
import { useUI, type CalView, type Tab } from '../state/ui'

export interface Shortcut {
  id: string
  keys: string[]
  match: (e: KeyboardEvent) => boolean
  label: string
  group: 'Genel' | 'Gezinme' | 'Görev'
  allowInInput?: boolean
  run: (e: KeyboardEvent) => void
}

const key = (e: KeyboardEvent) => e.key.toLowerCase()
const TABS: Tab[] = ['calendar', 'tasks', 'notes', 'summary']
const VIEWS: Record<string, CalView> = { m: 'month', w: 'week', d: 'day' }

function taskVisible(): boolean {
  const { tab, selectedTaskId } = useUI.getState()
  return !!selectedTaskId && (tab === 'calendar' || tab === 'tasks')
}

export async function toggleSelectedTask(): Promise<void> {
  if (!taskVisible()) return
  const { selectedTaskId, selectedOccDate } = useUI.getState()
  try {
    const task = await db.tasks.get(selectedTaskId!)
    if (!task) return
    await toggleTask(task, selectedOccDate, toLocalDate(new Date()))
  } catch {
    useUndo.getState().push('İşlem başarısız')
  }
}

export async function deleteSelectedTask(): Promise<void> {
  if (!taskVisible()) return
  const { selectedTaskId, selectedOccDate, selectTask } = useUI.getState()
  try {
    const task = await db.tasks.get(selectedTaskId!)
    if (!task) return
    let scope: Scope = 'all'
    if (needsDeleteScope(task, selectedOccDate)) {
      const chosen = await useScopeAsk.getState().ask(DELETE_SCOPE_TEXT)
      if (!chosen) return
      scope = chosen
    }
    await deleteWithScope(task, selectedOccDate, scope)
    selectTask(undefined)
  } catch {
    useUndo.getState().push('Silinemedi')
  }
}

function editSelectedTask() {
  const ui = useUI.getState()
  if (!ui.selectedTaskId) return
  if (ui.tab !== 'calendar' && ui.tab !== 'tasks') ui.setTab('tasks')
  const focus = (tries: number) => {
    const el = document.querySelector<HTMLInputElement>('[data-task-title]')
    if (el) el.focus()
    else if (tries > 0) setTimeout(() => focus(tries - 1), 30)
  }
  setTimeout(() => focus(10), 0)
}

export const shortcuts: Shortcut[] = [
  { id: 'quick-add', keys: ['N'], label: 'Hızlı ekleme çubuğuna odaklan', group: 'Genel', match: (e) => key(e) === 'n', run: () => useUI.getState().focusQuickAdd() },
  { id: 'palette', keys: ['Ctrl/⌘', 'K'], label: 'Arama / komut paleti', group: 'Genel', allowInInput: true, match: (e) => (e.ctrlKey || e.metaKey) && key(e) === 'k', run: () => useUI.getState().setOverlay('palette') },
  { id: 'help', keys: ['?'], label: 'Kısayol kartı', group: 'Genel', match: (e) => e.key === '?', run: () => useUI.getState().setOverlay('shortcuts') },
  { id: 'tabs', keys: ['1', '2', '3', '4'], label: 'Takvim / Görevler / Notlar / Özet', group: 'Gezinme', match: (e) => ['1', '2', '3', '4'].includes(e.key), run: (e) => useUI.getState().setTab(TABS[Number(e.key) - 1]) },
  { id: 'today', keys: ['T'], label: 'Bugüne dön', group: 'Gezinme', match: (e) => key(e) === 't', run: () => useUI.getState().goToday() },
  { id: 'period', keys: ['←', '→'], label: 'Önceki / sonraki dönem', group: 'Gezinme', match: (e) => e.key === 'ArrowLeft' || e.key === 'ArrowRight', run: (e) => useUI.getState().navigate(e.key === 'ArrowLeft' ? -1 : 1) },
  { id: 'view', keys: ['M', 'W', 'D'], label: 'Ay / hafta / gün görünümü', group: 'Gezinme', match: (e) => key(e) in VIEWS, run: (e) => useUI.getState().setCalView(VIEWS[key(e)]) },
  {
    id: 'complete', keys: ['Space'], label: 'Seçili görevi tamamla', group: 'Görev',
    match: (e) => e.key === ' ',
    run: (e) => {
      if (!taskVisible()) return
      if ((e.target as HTMLElement | null)?.closest?.('button, a, summary')) return
      e.preventDefault()
      void toggleSelectedTask()
    },
  },
  { id: 'edit', keys: ['E'], label: 'Seçili görevi düzenle', group: 'Görev', match: (e) => key(e) === 'e', run: (e) => { if (useUI.getState().selectedTaskId) { e.preventDefault(); editSelectedTask() } } },
  { id: 'delete', keys: ['Del', '⌫'], label: 'Seçili görevi sil (geri al ile)', group: 'Görev', match: (e) => e.key === 'Delete' || e.key === 'Backspace', run: () => void deleteSelectedTask() },
  {
    id: 'escape', keys: ['Esc'], label: 'Kart / palet kapat', group: 'Genel',
    match: (e) => e.key === 'Escape',
    run: () => {
      const ui = useUI.getState()
      if (ui.overlay) ui.setOverlay(undefined)
      else if (ui.selectedTaskId) ui.selectTask(undefined)
    },
  },
]

export const quickAddSyntax: { example: string; meaning: string }[] = [
  { example: 'bugün, yarın, öbür gün, cuma, 20.12, 20.12.2027', meaning: 'tarih (gün adı = bir sonraki o gün)' },
  { example: '14:00, 9.30, 14:00-15:30', meaning: 'saat / saat aralığı' },
  { example: '#etiket', meaning: 'etiket (yoksa oluşturulur)' },
  { example: '!1 !2 !3', meaning: 'öncelik (1 yüksek)' },
  { example: "her gün, her hafta, her salı, her ayın 1'i, her yıl", meaning: 'tekrar' },
  { example: 'h10dk, h1s, h1g (veya ⏰10dk)', meaning: 'hatırlatma: 10 dk / 1 saat / 1 gün önce; birden fazla yazılabilir' },
  { example: 'N toplantı notları', meaning: 'satır "N " ile başlarsa görev değil not olarak kaydedilir' },
]

export interface Command { id: string; label: string; run: () => void | Promise<void> }

const commands: Command[] = []
export function registerCommands(cmds: Command[]): void {
  for (const c of cmds) {
    const i = commands.findIndex((x) => x.id === c.id)
    if (i >= 0) commands[i] = c
    else commands.push(c)
  }
}
export function getCommands(): Command[] { return [...commands] }

const goTab = (id: string, label: string, tab: Tab): Command => ({ id, label, run: () => useUI.getState().setTab(tab) })

registerCommands([
  {
    id: 'new-note',
    label: 'Yeni not',
    run: async () => {
      const n = await createNote({ title: 'Başlıksız not' })
      useUI.getState().selectNote(n.id)
      useUI.getState().setTab('notes')
    },
  },
  { id: 'new-task', label: 'Yeni görev', run: () => useUI.getState().focusQuickAdd() },
  goTab('go-calendar', 'Takvime git', 'calendar'),
  goTab('go-tasks', 'Görevlere git', 'tasks'),
  goTab('go-notes', 'Notlara git', 'notes'),
  goTab('go-summary', 'Özete git', 'summary'),
  { id: 'go-today', label: 'Bugüne git', run: () => useUI.getState().goToday() },
  { id: 'backup-download', label: 'Yedeği indir', run: () => downloadBackup() },
  { id: 'backup-import', label: 'Yedeği içe aktar', run: () => openImportPicker() },
  { id: 'calendar-ics', label: 'Takvimi indir (.ics)', run: () => downloadCalendar() },
  { id: 'notes-zip', label: 'Notları indir (.zip)', run: () => downloadNotes() },
  { id: 'show-shortcuts', label: 'Kısayolları göster', run: () => useUI.getState().setOverlay('shortcuts') },
])
