import type { Note, Tag } from '../../db/types'
import { formatLongTR } from '../../lib/dates'
import { plainText } from '../../lib/markdown'

interface Node { type?: string; attrs?: { checked?: boolean }; content?: Node[] }
function countTasks(n: Node | undefined, acc = { done: 0, total: 0 }) {
  if (!n) return acc
  if (n.type === 'taskItem') {
    acc.total++
    if (n.attrs?.checked) acc.done++
  }
  n.content?.forEach((c) => countTasks(c, acc))
  return acc
}

export function NoteCard({ note, tags, selected, onSelect }: { note: Note; tags: Tag[]; selected: boolean; onSelect: () => void }) {
  const title = note.kind === 'daily' && note.dailyDate ? formatLongTR(note.dailyDate) : note.title
  const preview = plainText(note.content).replace(/\s+/g, ' ').slice(0, 80)
  const { done, total } = countTasks(note.content as Node)
  return (
    <li>
      <button
        type="button"
        className={`note-card${note.pinned ? ' note-card-pinned' : ''}${selected ? ' note-card-selected' : ''}`}
        aria-current={selected || undefined}
        onClick={onSelect}
      >
        <span className="note-card-head">
          {note.pinned && <span aria-label="Sabit">📌 </span>}
          <b>{title}</b>
          {note.kind === 'list' && <span className="chip">liste</span>}
          {note.kind === 'daily' && <span className="chip">günlük</span>}
          {tags.filter((t) => note.tagIds.includes(t.id)).map((t) => <span key={t.id} className="chip">#{t.name}</span>)}
        </span>
        <small>{note.kind === 'list' && total > 0 ? `${done}/${total}${preview ? ` · ${preview}` : ''}` : preview}</small>
      </button>
    </li>
  )
}
