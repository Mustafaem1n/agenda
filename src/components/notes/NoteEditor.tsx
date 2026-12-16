import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { deleteNote, ensureTags, getOrCreateDailyNote, updateNote } from '../../db/repo'
import type { ID, LocalDate, Note } from '../../db/types'
import { formatLongTR } from '../../lib/dates'
import { downloadBlob } from '../../lib/download'
import { noteDisplayTitle, noteFileName, toMarkdown } from '../../lib/markdown'
import { useUI } from '../../state/ui'
import { useUndo } from '../tasks/UndoToast'
import { NoteLink, TaskLink } from './linkNodes'

interface Suggest {
  kind: 'note' | 'task'
  query: string
  from: number
  to: number
}
interface Item { id: ID; title: string }

const extensions = [
  StarterKit.configure({ link: false, underline: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, orderedList: false }),
  TaskList,
  TaskItem.configure({ nested: true }),
  NoteLink,
  TaskLink,
]

const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

function detect(editor: Editor): Suggest | null {
  const { $from, empty, from } = editor.state.selection
  if (!empty || !$from.parent.isTextblock) return null
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
  const n = /\[\[([^[\]]*)$/.exec(before)
  if (n) return { kind: 'note', query: n[1], from: from - n[0].length, to: from }
  const t = /(?:^|[\s￼])@([^@]*)$/.exec(before)
  if (t && t[1] !== '' && !/^\s/.test(t[1])) return { kind: 'task', query: t[1], from: from - t[1].length - 1, to: from }
  return null
}

function hhmm(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export interface NoteEditorProps {
  noteId?: ID
  /** Günlük not modu: ilgili günün notu (yoksa ilk kayıtta oluşturulur) */
  date?: LocalDate
}

export function NoteEditor({ noteId, date }: NoteEditorProps) {
  const res = useLiveQuery(
    async () => ({
      key: date ?? noteId,
      note: date ? await db.notes.where('dailyDate').equals(date).first() : noteId ? await db.notes.get(noteId) : undefined,
    }),
    [date, noteId],
  )
  if (!res || res.key !== (date ?? noteId)) return null
  if (!date && !res.note) return <p>Not bulunamadı.</p>
  return <NoteBody key={date ?? noteId} note={res.note} date={date} />
}

function NoteBody({ note, date }: { note?: Note; date?: LocalDate }) {
  const compact = date !== undefined
  const notes = useLiveQuery(() => db.notes.toArray(), [])
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const allTags = useLiveQuery(() => db.tags.toArray(), [])
  const [tagDraft, setTagDraft] = useState('')
  const live = useLiveQuery(async () => (note ? await db.notes.get(note.id) : undefined), [note?.id])
  const cur = live ?? note
  const selectNote = useUI((s) => s.selectNote)
  const push = useUndo((s) => s.push)

  const [title, setTitle] = useState(note?.title ?? '')
  const [savedAt, setSavedAt] = useState<number | undefined>()
  const [sug, setSug] = useState<Suggest | null>(null)
  const [idx, setIdx] = useState(0)

  const pending = useRef<{ content?: unknown; title?: string }>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const noteRef = useRef(note)
  const sugRef = useRef<Suggest | null>(null)
  const itemsRef = useRef<Item[]>([])
  const idxRef = useRef(0)
  const dataRef = useRef({ notes: [] as Note[], tasks: [] as { id: ID; title: string }[] })
  dataRef.current = { notes: notes ?? [], tasks: tasks ?? [] }

  const flush = async () => {
    clearTimeout(timer.current)
    const patch = pending.current
    if (patch.content === undefined && patch.title === undefined) return
    pending.current = {}
    try {
      if (!noteRef.current) noteRef.current = await getOrCreateDailyNote(date as LocalDate)
      await updateNote(noteRef.current.id, patch)
      setSavedAt(Date.now())
    } catch {
      pending.current = { ...patch, ...pending.current }
    }
  }
  const schedule = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 800)
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => void flushRef.current(), [])

  const items: Item[] = (() => {
    if (!sug) return []
    const q = lower(sug.query.trim())
    const pool: Item[] =
      sug.kind === 'note'
        ? dataRef.current.notes
            .filter((n) => n.id !== noteRef.current?.id)
            .map((n) => ({ id: n.id, title: noteDisplayTitle(n) }))
        : dataRef.current.tasks
    return pool.filter((i) => lower(i.title).includes(q)).slice(0, 6)
  })()
  itemsRef.current = items
  sugRef.current = sug
  idxRef.current = idx

  const pick = (editor: Editor, item: Item) => {
    const s = sugRef.current
    if (!s) return
    editor
      .chain()
      .focus()
      .deleteRange({ from: s.from, to: s.to })
      .insertContent([{ type: s.kind === 'note' ? 'noteLink' : 'taskLink', attrs: { id: item.id } }, { type: 'text', text: ' ' }])
      .run()
    setSug(null)
  }
  const pickRef = useRef(pick)
  pickRef.current = pick

  const editor = useEditor({
    extensions,
    content: (note?.content as JSONContent | null) ?? undefined,
    editorProps: {
      attributes: { 'aria-label': compact ? 'Günlük not' : 'Not içeriği', class: 'note-editor-content' },
      handleKeyDown: (view, e) => {
        if (!sugRef.current) return false
        const list = itemsRef.current
        if (e.key === 'Escape') { setSug(null); return true }
        if (list.length === 0) return false
        if (e.key === 'ArrowDown') { setIdx((idxRef.current + 1) % list.length); return true }
        if (e.key === 'ArrowUp') { setIdx((idxRef.current - 1 + list.length) % list.length); return true }
        if (e.key === 'Enter' || e.key === 'Tab') {
          const item = list[Math.min(idxRef.current, list.length - 1)]
          const ed = (view as unknown as { editor?: Editor }).editor
          if (ed) pickRef.current(ed, item)
          return true
        }
        return false
      },
      handleDOMEvents: { blur: () => { void flushRef.current(); return false } },
    },
    onUpdate: ({ editor }) => {
      pending.current = { ...pending.current, content: editor.getJSON() }
      schedule()
      setSug(detect(editor))
      setIdx(0)
    },
    onSelectionUpdate: ({ editor }) => setSug(detect(editor)),
  })
  useEffect(() => {
    if (editor) (editor.view as unknown as { editor?: Editor }).editor = editor
  }, [editor])

  const patchNote = async (patch: Partial<Note>) => {
    const n = noteRef.current ?? (await getOrCreateDailyNote(date as LocalDate))
    noteRef.current = n
    await updateNote(n.id, patch)
    setSavedAt(Date.now())
  }

  const toggleList = () => {
    if (!editor) return
    const wasEmpty = editor.isEmpty
    editor.chain().focus().toggleTaskList().run()
    if (wasEmpty && cur && cur.kind === 'free' && editor.isActive('taskList')) void patchNote({ kind: 'list' })
  }

  const addTag = async () => {
    const name = tagDraft.trim().replace(/^#/, '')
    if (!name || !cur) return
    const [id] = await ensureTags([name])
    if (!cur.tagIds.includes(id)) await patchNote({ tagIds: [...cur.tagIds, id] })
    setTagDraft('')
  }

  const exportMd = () => {
    if (!editor || !cur) return
    const nm = new Map(dataRef.current.notes.map((n) => [n.id, noteDisplayTitle(n)]))
    const tm = new Map(dataRef.current.tasks.map((t) => [t.id, t.title]))
    const md = toMarkdown(editor.getJSON(), { note: (id) => nm.get(id), task: (id) => tm.get(id) })
    downloadBlob(noteFileName(cur), new Blob([`# ${noteDisplayTitle({ ...cur, title })}\n\n${md}\n`], { type: 'text/markdown' }))
  }

  const remove = async () => {
    if (!cur) return
    await flush()
    const snapshot = (await db.notes.get(cur.id)) ?? cur
    await deleteNote(snapshot.id)
    selectNote(undefined)
    push('Not silindi', async () => {
      await db.notes.put(snapshot)
      selectNote(snapshot.id)
    })
  }

  const btn = (label: string, on: boolean, run: () => void, name?: string) => (
    <button type="button" className="chip note-tb-btn" aria-pressed={on} aria-label={name} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  )

  return (
    <div className="note-editor">
      {!compact && cur && (
        cur.kind === 'daily' && cur.dailyDate
          ? <h2 className="note-editor-title">{formatLongTR(cur.dailyDate)}</h2>
          : (
            <input
              className="dashed-input note-title-input"
              aria-label="Not başlığı"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                pending.current = { ...pending.current, title: e.target.value }
                schedule()
              }}
              onBlur={() => void flush()}
            />
          )
      )}
      {!compact && cur && (
        <div className="note-tags" aria-label="Etiketler">
          {(allTags ?? []).filter((t) => cur.tagIds.includes(t.id)).map((t) => (
            <span key={t.id} className="chip">
              #{t.name}{' '}
              <button type="button" className="note-tag-x" aria-label={`Etiketi kaldır: ${t.name}`} onClick={() => void patchNote({ tagIds: cur.tagIds.filter((x) => x !== t.id) })}>×</button>
            </span>
          ))}
          <input
            className="dashed-input note-tag-input"
            aria-label="Etiket ekle"
            placeholder="#etiket"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addTag() } }}
          />
        </div>
      )}
      <div className="note-toolbar" role="toolbar" aria-label="Biçim">
        {btn('B', !!editor?.isActive('bold'), () => editor?.chain().focus().toggleBold().run(), 'Kalın')}
        {btn('I', !!editor?.isActive('italic'), () => editor?.chain().focus().toggleItalic().run(), 'İtalik')}
        {btn('H başlık', !!editor?.isActive('heading'), () => editor?.chain().focus().toggleHeading({ level: 2 }).run(), 'Başlık')}
        {btn('• madde', !!editor?.isActive('bulletList'), () => editor?.chain().focus().toggleBulletList().run(), 'Madde')}
        {btn('☐ Liste', !!editor?.isActive('taskList'), toggleList, 'Liste')}
        {!compact && cur && btn('📌 Sabitle', cur.pinned, () => void patchNote({ pinned: !cur.pinned }), 'Sabitle')}
        {!compact && cur && btn('⤓ .md', false, exportMd, 'Markdown indir')}
        {!compact && cur && <button type="button" className="btn" onClick={() => void remove()}>Sil</button>}
      </div>
      <div className="note-editor-wrap">
        <EditorContent editor={editor} />
        {sug && items.length > 0 && editor && (
          <ul className="note-suggest" role="listbox" aria-label={sug.kind === 'note' ? 'Not önerileri' : 'Görev önerileri'}>
            {items.map((it, i) => (
              <li key={it.id} role="option" aria-selected={i === idx} className={i === idx ? 'on' : undefined} onMouseDown={(e) => { e.preventDefault(); pick(editor, it) }}>
                {it.title}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="note-status" aria-live="polite">{savedAt ? `Otomatik kaydedildi · ${hhmm(savedAt)}` : ''}</p>
    </div>
  )
}
