import { useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../../db/db'
import { createNote } from '../../db/repo'
import type { Note, Task } from '../../db/types'
import { noteDisplayTitle, plainText } from '../../lib/markdown'
import { getCommands } from '../../shortcuts/registry'
import { useUI } from '../../state/ui'
import { useUndo } from '../tasks/UndoToast'

interface Item { key: string; group: 'Notlar' | 'Görevler' | 'Komutlar'; label: string; run: () => void | Promise<void> }

const lower = (s: string) => s.toLocaleLowerCase('tr')
const MAX = 5

export function CommandPalette() {
  const { setOverlay, selectNote, selectTask, setTab } = useUI.getState()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [notes, setNotes] = useState<Note[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => prev?.focus?.()
  }, [])
  useEffect(() => {
    let alive = true
    void Promise.all([db.notes.toArray(), db.tasks.toArray()]).then(([n, t]) => {
      if (!alive) return
      setNotes(n.sort((a, b) => b.updatedAt - a.updatedAt))
      setTasks(t)
    })
    return () => { alive = false }
  }, [])

  const items = useMemo<Item[]>(() => {
    const q = lower(query.trim())
    const close = () => setOverlay(undefined)
    const noteItems = notes
      .filter((n) => lower(`${noteDisplayTitle(n)} ${plainText(n.content)}`).includes(q))
      .slice(0, MAX)
      .map<Item>((n) => ({ key: `n-${n.id}`, group: 'Notlar', label: noteDisplayTitle(n), run: () => { selectNote(n.id); setTab('notes'); close() } }))
    const taskItems = tasks
      .filter((t) => lower(`${t.title} ${t.note ?? ''}`).includes(q))
      .slice(0, MAX)
      .map<Item>((t) => ({ key: `t-${t.id}`, group: 'Görevler', label: t.title, run: () => { selectTask(t.id); setTab('tasks'); close() } }))
    const cmdItems = getCommands()
      .filter((c) => lower(c.label).includes(q))
      .map<Item>((c) => ({ key: `c-${c.id}`, group: 'Komutlar', label: c.label, run: async () => { close(); await c.run() } }))
    const title = query.trim()
    if (title && !notes.some((n) => lower(noteDisplayTitle(n)) === q)) {
      cmdItems.unshift({
        key: 'c-create-note', group: 'Komutlar', label: `+ "${title}" adlı yeni not`,
        run: async () => { close(); const n = await createNote({ title }); selectNote(n.id); setTab('notes') },
      })
    }
    return [...noteItems, ...taskItems, ...cmdItems.slice(0, MAX)]
  }, [query, notes, tasks, setOverlay, selectNote, selectTask, setTab])

  const runItem = (i: Item) => {
    Promise.resolve()
      .then(() => i.run())
      .catch(() => useUndo.getState().push('İşlem başarısız'))
  }

  const idx = Math.min(active, Math.max(items.length - 1, 0))

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); setOverlay(undefined) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(idx + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(idx - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) runItem(items[idx]) }
  }

  const groups = (['Notlar', 'Görevler', 'Komutlar'] as const).map((g) => ({ g, list: items.filter((i) => i.group === g) })).filter((x) => x.list.length)

  return (
    <div className="overlay-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOverlay(undefined) }}>
      <div className="overlay-dialog palette paper" role="dialog" aria-modal="true" aria-label="Komut paleti" onKeyDown={onKeyDown}>
        <input
          ref={inputRef}
          className="dashed-input palette-input"
          placeholder="Not, görev veya komut ara…"
          aria-label="Ara"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={items[idx] ? `palette-${items[idx].key}` : undefined}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0) }}
        />
        <div id="palette-list" role="listbox" aria-label="Sonuçlar">
          {groups.map(({ g, list }) => (
            <div key={g} role="group" aria-label={g}>
              <div className="palette-group">{g}</div>
              {list.map((i) => (
                <div
                  key={i.key}
                  id={`palette-${i.key}`}
                  role="option"
                  aria-selected={items[idx]?.key === i.key}
                  className={`palette-item${items[idx]?.key === i.key ? ' active' : ''}`}
                  onMouseMove={() => setActive(items.indexOf(i))}
                  onClick={() => runItem(i)}
                >
                  {i.label}
                </div>
              ))}
            </div>
          ))}
          {!groups.length && <p className="palette-empty">Sonuç yok.</p>}
        </div>
      </div>
    </div>
  )
}
