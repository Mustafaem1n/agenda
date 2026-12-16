import { useUI } from '../../state/ui'
import { TABS } from './BookmarkTabs'

export function MobileNav() {
  const tab = useUI((s) => s.tab)
  const setTab = useUI((s) => s.setTab)
  const focusQuickAdd = useUI((s) => s.focusQuickAdd)
  return (
    <nav className="mobile-nav" aria-label="Menü">
      {TABS.slice(0, 2).map((t) => (
        <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
          {t.label}
        </button>
      ))}
      <button type="button" className="mobile-add" aria-label="Hızlı ekle" onClick={focusQuickAdd}>
        +
      </button>
      {TABS.slice(2).map((t) => (
        <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
          {t.label}
        </button>
      ))}
    </nav>
  )
}
