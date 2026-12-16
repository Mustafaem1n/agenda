export interface ToastItem {
  key: string
  text: string
}

interface Props {
  toasts: ToastItem[]
  onDone: (key: string) => void
  onSnooze: (key: string, minutes: number) => void
  onTomorrow: (key: string) => void
  onClose: (key: string) => void
}

export function ReminderToasts({ toasts, onDone, onSnooze, onTomorrow, onClose }: Props) {
  if (toasts.length === 0) return null
  return (
    <div className="reminder-toasts">
      {toasts.slice(0, 3).map((t) => (
        <div key={t.key} className="reminder-toast" role="alert">
          <span className="reminder-toast-text">{t.text}</span>
          <button type="button" className="reminder-toast-close" aria-label="Kapat" onClick={() => onClose(t.key)}>×</button>
          <div className="reminder-toast-actions">
            <button type="button" className="btn" onClick={() => onDone(t.key)}>Tamamlandı</button>
            <button type="button" className="btn" onClick={() => onSnooze(t.key, 10)}>10 dk ertele</button>
            <button type="button" className="btn" onClick={() => onSnooze(t.key, 60)}>1 saat ertele</button>
            <button type="button" className="btn" onClick={() => onTomorrow(t.key)}>Yarına at</button>
          </div>
        </div>
      ))}
    </div>
  )
}
