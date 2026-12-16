import { AgendaBook } from './components/shell/AgendaBook'
import { BackupBanner } from './components/shell/BackupBanner'
import { HelpButton } from './components/shell/HelpButton'
import { MobileNav } from './components/shell/MobileNav'
import { QuickAddBar } from './components/shell/QuickAddBar'
import { CalendarTab } from './components/calendar/CalendarTab'
import { DayPage } from './components/calendar/DayPage'
import { TaskDetailCard } from './components/tasks/TaskDetailCard'
import { TasksTab } from './components/tasks/TasksTab'
import { UndoToast } from './components/tasks/UndoToast'
import { ScopeHost } from './components/tasks/ScopeDialog'
import { NotesTab } from './components/notes/NotesTab'
import { NoteEditor } from './components/notes/NoteEditor'
import { ReminderService } from './components/reminders/ReminderService'
import { useUI, type Tab } from './state/ui'
import { useShortcuts } from './shortcuts/useShortcuts'
import { CommandPalette } from './components/palette/CommandPalette'
import { SummaryLeft, SummaryRight } from './components/summary/SummaryTab'
import { UpdatePrompt } from './components/shell/UpdatePrompt'
import { EmptyState } from './components/shell/EmptyState'
import { ShortcutCard } from './components/shortcuts/ShortcutCard'

const PLACEHOLDERS: Record<Tab, { title: string; left: string; right: string }> = {
  calendar: { title: 'Takvim', left: 'Ay, hafta ve gün görünümü burada olacak.', right: 'Seçili günün görevleri burada olacak.' },
  tasks: { title: 'Görevler', left: 'Görev listesi burada olacak.', right: 'Görev ayrıntısı burada olacak.' },
  notes: { title: 'Notlar', left: 'Not listesi burada olacak.', right: 'Not düzenleyici burada olacak.' },
  summary: { title: 'Özet', left: 'Haftalık özet burada olacak.', right: 'Alışkanlıklar ve yedek burada olacak.' },
}

export default function App() {
  const tab = useUI((s) => s.tab)
  const p = PLACEHOLDERS[tab]
  const selectedTaskId = useUI((s) => s.selectedTaskId)
  const occDate = useUI((s) => s.selectedOccDate)
  const selectedNoteId = useUI((s) => s.selectedNoteId)
  const selectedDate = useUI((s) => s.selectedDate)
  const selectTask = useUI((s) => s.selectTask)
  const overlay = useUI((s) => s.overlay)
  useShortcuts()
  return (
    <div className="app-shell">
      <BackupBanner />
      <header className="app-header">
        <h1 className="app-title">Ajanda</h1>
        <QuickAddBar />
      </header>
      <AgendaBook
        left={tab === 'calendar' ? <CalendarTab /> : tab === 'tasks' ? <TasksTab /> : tab === 'notes' ? <NotesTab /> : <SummaryLeft />}
        right={
          tab === 'calendar' ? (
            selectedTaskId ? (
              <>
                <button type="button" className="btn" onClick={() => selectTask(undefined)}>← Güne dön</button>
                <TaskDetailCard taskId={selectedTaskId} occDate={occDate} />
              </>
            ) : <><EmptyState /><DayPage date={selectedDate} /></>
          ) : tab === 'tasks' && selectedTaskId ? <TaskDetailCard taskId={selectedTaskId} occDate={occDate} /> : tab === 'notes' ? (selectedNoteId ? <NoteEditor noteId={selectedNoteId} /> : <p>Bir not seç ya da yeni not oluştur.</p>) : tab === 'summary' ? <SummaryRight /> : <p>{p.right}</p>
        }
      />
      <UndoToast />
      <ScopeHost />
      <UpdatePrompt />
      <ReminderService />
      <HelpButton />
      <MobileNav />
      {overlay === 'palette' && <CommandPalette />}
      {overlay === 'shortcuts' && <ShortcutCard />}
    </div>
  )
}
