import { addDays, fromLocal } from '../../lib/dates'
import type { LocalDate } from '../../db/types'
import type { WeeklyStats as Stats } from '../../lib/stats'

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
const SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

/** "14–20 Ara" (ay değişirse "28 Ara – 3 Oca"). */
export function weekLabel(start: LocalDate): string {
  const a = fromLocal(start)
  const b = fromLocal(addDays(start, 6))
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
}

export function WeeklyStats({ stats, todayIndex }: { stats: Stats; todayIndex: number }) {
  const max = Math.max(...stats.perDay, 1)
  const diff = stats.completed - stats.prevCompleted
  return (
    <div className="weekly-stats">
      <div className="stat-boxes">
        <div className="card stat-box">
          <strong className="stat-num">{stats.completed}</strong>
          <span>tamamlandı</span>
          <small>
            {diff === 0 ? 'geçen haftayla aynı' : `geçen haftadan ${Math.abs(diff)} ${diff > 0 ? 'fazla' : 'az'}`}
          </small>
        </div>
        <div className="card stat-box">
          <strong className="stat-num">{stats.overdue.length}</strong>
          <span>geciken</span>
          <small>{stats.overdue.slice(0, 2).map((o) => o.title).join(', ') || 'yok'}</small>
        </div>
        <div className="card stat-box">
          <strong className="stat-num">{stats.notesWritten}</strong>
          <span>not yazıldı</span>
        </div>
      </div>
      <div className="bar-chart" role="group" aria-label="Günlük tamamlanan görevler">
        {stats.perDay.map((n, i) => (
          <div key={i} className="bar-col">
            <span className="bar-count">{n}</span>
            <div className="bar-track">
              <div
                className={`bar${i === todayIndex ? ' bar-today' : ''}`}
                role="img"
                aria-label={`${DAYS[i]}: ${n} tamamlandı`}
                style={{ height: `${(n / max) * 100}%` }}
              />
            </div>
            <span className="bar-label">{SHORT[i]}</span>
          </div>
        ))}
      </div>
      {stats.byTag.length > 0 && (
        <ul className="tag-dist" aria-label="Etiketlere göre tamamlananlar">
          {stats.byTag.map((t) => (
            <li key={t.name}>
              <span className="chip" style={{ background: t.color, color: '#efe3cb', borderColor: t.color }}>{t.name}</span> {t.count}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
