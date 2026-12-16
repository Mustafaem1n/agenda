import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { createNote } from '../../db/repo'
import { useUI } from '../../state/ui'
import { NoteCard } from './NoteCard'

type Filter = 'all' | 'pinned' | 'daily' | 'list' | { tag: string }

export function NotesTab() {
  const notes = useLiveQuery(() => db.notes.toArray(), [])
  const tags = useLiveQuery(() => db.tags.toArray(), [])
  const selectedNoteId = useUI((s) => s.selectedNoteId)
  const selectNote = useUI((s) => s.selectNote)
  const [filter, setFilter] = useState<Filter>('all')
  if (!notes || !tags) return <p>Yükleniyor…</p>

  const usedTags = tags.filter((t) => notes.some((n) => n.tagIds.includes(t.id)))
  const visible = notes
    .filter((n) =>
      filter === 'all' ? true
      : filter === 'pinned' ? n.pinned
      : filter === 'daily' || filter === 'list' ? n.kind === filter
      : n.tagIds.includes(filter.tag),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)

  const chip = (label: string, on: boolean, f: Filter) => (
    <button key={label} type="button" className="chip" aria-pressed={on} onClick={() => setFilter(f)}>{label}</button>
  )
  return (
    <div className="notes-tab">
      <div className="cal-head">
        <h2>Notlar</h2>
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => selectNote((await createNote({ title: 'Yeni not' })).id)}
        >
          + Yeni not
        </button>
      </div>
      <div className="tag-filter" role="group" aria-label="Süzgeç">
        {chip('Tümü', filter === 'all', 'all')}
        {chip('📌 Sabit', filter === 'pinned', 'pinned')}
        {chip('Günlük', filter === 'daily', 'daily')}
        {chip('Liste', filter === 'list', 'list')}
        {usedTags.map((t) => chip(`#${t.name}`, typeof filter === 'object' && filter.tag === t.id, { tag: t.id }))}
      </div>
      {visible.length === 0 ? <p>Not yok.</p> : (
        <ul className="note-list">
          {visible.map((n) => (
            <NoteCard key={n.id} note={n} tags={tags} selected={selectedNoteId === n.id} onSelect={() => selectNote(n.id)} />
          ))}
        </ul>
      )}
    </div>
  )
}
