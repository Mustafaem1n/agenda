import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { parseQuickAdd } from '../../lib/quickAdd'
import { createNote, createTask, ensureTags } from '../../db/repo'
import { useUI } from '../../state/ui'

export function QuickAddBar() {
  const [text, setText] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const nonce = useUI((s) => s.quickAddFocusNonce)
  const parsed = useMemo(() => parseQuickAdd(text, new Date()), [text])

  useEffect(() => {
    if (nonce > 0) ref.current?.focus()
  }, [nonce])

  async function submit() {
    const p = parseQuickAdd(text, new Date())
    if (!p.title) return
    if (p.kind === 'note') {
      await createNote({ title: p.title, kind: 'free' })
    } else {
      const tagIds = await ensureTags(p.tags)
      await createTask({
        title: p.title,
        date: p.date,
        start: p.start,
        end: p.end,
        tagIds,
        priority: p.priority,
        recurrence: p.recurrence,
        reminders: p.reminders,
      })
    }
    setText('')
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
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
            <span key={i} className="chip" style={c.muted ? { opacity: 0.7 } : undefined}>{c.label}</span>
          ))}
        </div>
      )}
    </div>
  )
}
