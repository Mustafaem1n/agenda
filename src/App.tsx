import { AgendaBook } from './components/shell/AgendaBook'
import { HelpButton } from './components/shell/HelpButton'
import { MobileNav } from './components/shell/MobileNav'
import { QuickAddBar } from './components/shell/QuickAddBar'
import { TaskDetailCard } from './components/tasks/TaskDetailCard'
import { TasksTab } from './components/tasks/TasksTab'
import { UndoToast } from './components/tasks/UndoToast'
import { useUI, type Tab } from './state/ui'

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
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Ajanda</h1>
        <QuickAddBar />
      </header>
      <AgendaBook
        left={tab === 'tasks' ? <TasksTab /> : <><h2>{p.title}</h2><p>{p.left}</p></>}
        right={tab === 'tasks' && selectedTaskId ? <TaskDetailCard taskId={selectedTaskId} occDate={occDate} /> : <p>{p.right}</p>}
      />
      <UndoToast />
      <HelpButton />
      <MobileNav />
    </div>
  )
}
