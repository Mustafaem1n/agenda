import { addMonthsLabel } from './label'
import { useUI, type CalView } from '../../state/ui'
import { MonthView } from './MonthView'

const VIEWS: [CalView, string][] = [['month', 'Ay'], ['week', 'Hafta'], ['day', 'Gün']]

export function CalendarTab() {
  const selectedDate = useUI((s) => s.selectedDate)
  const calView = useUI((s) => s.calView)
  const setCalView = useUI((s) => s.setCalView)
  const navigate = useUI((s) => s.navigate)
  const goToday = useUI((s) => s.goToday)
  return (
    <div className="calendar-tab">
      <div className="cal-head">
        <h2>{addMonthsLabel(selectedDate)}</h2>
        <div className="cal-switch" role="group" aria-label="Görünüm">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" className="chip" aria-pressed={calView === v} onClick={() => setCalView(v)}>{label}</button>
          ))}
        </div>
        <div className="cal-nav">
          <button type="button" className="btn" aria-label="Önceki" onClick={() => navigate(-1)}>←</button>
          <button type="button" className="btn" onClick={goToday}>Bugün</button>
          <button type="button" className="btn" aria-label="Sonraki" onClick={() => navigate(1)}>→</button>
        </div>
      </div>
      {calView === 'month' ? <MonthView /> : <p>{calView === 'week' ? 'Hafta' : 'Gün'} görünümü yakında</p>}
    </div>
  )
}
