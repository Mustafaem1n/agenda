import { AgendaBook } from './components/shell/AgendaBook'
import { HelpButton } from './components/shell/HelpButton'
import { MobileNav } from './components/shell/MobileNav'
import { QuickAddBar } from './components/shell/QuickAddBar'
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
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Ajanda</h1>
        <QuickAddBar />
      </header>
      <AgendaBook
        left={<><h2>{p.title}</h2><p>{p.left}</p></>}
        right={<p>{p.right}</p>}
      />
      <HelpButton />
      <MobileNav />
    </div>
  )
}
