import { useUI, type Tab } from '../../state/ui'

export const TABS: { id: Tab; label: string }[] = [
  { id: 'calendar', label: 'Takvim' },
  { id: 'tasks', label: 'Görevler' },
  { id: 'notes', label: 'Notlar' },
  { id: 'summary', label: 'Özet' },
]

export function BookmarkTabs() {
  const tab = useUI((s) => s.tab)
  const setTab = useUI((s) => s.setTab)
  return (
    <div className="bookmark-tabs" role="tablist" aria-orientation="vertical" aria-label="Bölümler">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          className={`bookmark-tab${tab === t.id ? ' active' : ''}`}
          onClick={() => setTab(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
