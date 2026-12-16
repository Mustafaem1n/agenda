import { useUI } from '../../state/ui'

export function HelpButton() {
  const setOverlay = useUI((s) => s.setOverlay)
  return (
    <button type="button" className="help-btn" aria-label="Kısayollar" onClick={() => setOverlay('shortcuts')}>
      (?)
    </button>
  )
}
