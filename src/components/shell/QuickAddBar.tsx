import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { parseQuickAdd } from '../../lib/quickAdd'
import * as repo from '../../db/repo'
import { maybeAskNotificationPermission } from '../../lib/notify'
import { useUI } from '../../state/ui'

export function QuickAddBar() {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const ref = useRef<HTMLInputElement>(null)
  const nonce = useUI((s) => s.quickAddFocusNonce)
  const parsed = useMemo(() => parseQuickAdd(text, new Date()), [text])

  useEffect(() => {
    if (nonce > 0) ref.current?.focus()
  }, [nonce])

  async function submit() {
    if (busy.current) return
    const p = parseQuickAdd(text, new Date())
    if (!p.title) return
    busy.current = true
    setError('')
    try {
      if (p.kind === 'note') {
        await repo.createNote({ title: p.title, kind: 'free' })
      } else {
        const tagIds = await repo.ensureTags(p.tags)
        await repo.createTask({
          title: p.title,
          date: p.date,
          start: p.start,
          end: p.end,
          tagIds,
          priority: p.priority,
          recurrence: p.recurrence,
          reminders: p.reminders,
        })
        if (p.reminders.length > 0) void maybeAskNotificationPermission()
      }
      setText('')
    } catch {
      setError('Kaydedilemedi, tekrar dene.')
    } finally {
      busy.current = false
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'Enter') {
      e.preventDefault()
      void submit()
    }
  }

  return (
    <div className="quick-add">
      <input
        ref={ref}
        className="dashed-input quick-add-input"
        aria-label="Hızlı ekle"
        placeholder="Hızlı ekle: yarın 14:00 dişçi #sağlık  (not için N ile başla)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {text.trim() && parsed.chips.length > 0 && (
        <div className="quick-add-chips" aria-live="polite">
          <span>Anladığım:</span>
          {parsed.chips.map((c, i) => (
            <span key={i} className="chip" style={c.muted ? { borderStyle: 'dashed', fontStyle: 'italic' } : undefined}>{c.label}</span>
          ))}
        </div>
      )}
      {error && <div className="quick-add-error" role="alert">{error}</div>}
    </div>
  )
}
