import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { TAG_COLORS, createTask, ensureTags, updateTask } from '../../db/repo'
import type { ID, LocalDate, Priority, Recurrence, Subtask, Task } from '../../db/types'
import { dayDiff } from '../../lib/dates'
import { downloadBlob } from '../../lib/download'
import { icsFileName, taskToIcs } from '../../lib/ics'
import { detachOccurrence, moveFollowing, shiftSeries } from '../../lib/recurrence'
import { maybeAskNotificationPermission } from '../../lib/notify'
import { useUI } from '../../state/ui'
import { Stamp } from '../shell/Stamp'
import { DELETE_SCOPE_TEXT, ScopeDialog, type Scope } from './ScopeDialog'
import { deleteWithScope, needsDeleteScope } from './deleteTask'

const PRESETS: [number, string][] = [[10, '10 dk önce'], [30, '30 dk önce'], [60, '1 saat önce'], [1440, '1 gün önce']]

export function reminderLabel(m: number): string {
  if (m % 1440 === 0) return `${m / 1440} gün önce`
  if (m % 60 === 0) return `${m / 60} saat önce`
  return `${m} dk önce`
}

export function TaskDetailCard({ taskId, occDate }: { taskId: ID; occDate?: LocalDate }) {
  const task = useLiveQuery(() => db.tasks.get(taskId), [taskId])
  if (!task) return <p>Görev bulunamadı.</p>
  return <TaskForm key={`${task.id}:${occDate ?? ''}`} task={task} occDate={occDate} />
}

function TaskForm({ task, occDate }: { task: Task; occDate?: LocalDate }) {
  const tags = useLiveQuery(() => db.tags.toArray(), []) ?? []
  const selectTask = useUI((s) => s.selectTask)
  const initialDate = occDate ?? task.date ?? ''
  const [title, setTitle] = useState(task.title)
  const [date, setDate] = useState(initialDate)
  const [start, setStart] = useState(task.start ?? '')
  const [end, setEnd] = useState(task.end ?? '')
  const [priority, setPriority] = useState<Priority | undefined>(task.priority)
  const [tagIds, setTagIds] = useState<ID[]>(task.tagIds)
  const [reminders, setReminders] = useState<number[]>(task.reminders)
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks)
  const [note, setNote] = useState(task.note)
  const [freq, setFreq] = useState<Recurrence['freq'] | ''>(task.recurrence?.freq ?? '')
  const [endType, setEndType] = useState<Recurrence['end']['type']>(task.recurrence?.end.type ?? 'never')
  const [endDate, setEndDate] = useState(task.recurrence?.end.type === 'until' ? task.recurrence.end.date : '')
  const [endCount, setEndCount] = useState(task.recurrence?.end.type === 'count' ? task.recurrence.end.count : 5)
  const [menuOpen, setMenuOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const [newSub, setNewSub] = useState('')
  const [newTag, setNewTag] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [pending, setPending] = useState<Partial<Task> | undefined>()
  const [askDelete, setAskDelete] = useState(false)

  const buildRecurrence = (): Recurrence | undefined => {
    if (!freq) return undefined
    const e: Recurrence['end'] =
      endType === 'until' && endDate ? { type: 'until', date: endDate }
      : endType === 'count' ? { type: 'count', count: Math.max(1, endCount) }
      : { type: 'never' }
    const old = task.recurrence
    return { ...(old && old.freq === freq ? old : { freq }), freq, end: e }
  }

  const save = async () => {
    const rec = buildRecurrence()
    const recChanged = JSON.stringify(rec) !== JSON.stringify(task.recurrence)
    if (freq && !date) { setError('Tekrarlı görev için tarih gerekli.'); return }
    setError(undefined)
    if (reminders.length > 0) void maybeAskNotificationPermission()
    const patch: Partial<Task> = {
      title: title.trim() || task.title,
      start: start || undefined,
      end: end || undefined,
      priority,
      tagIds,
      reminders,
      subtasks,
      note,
    }
    if (recChanged) patch.recurrence = rec
    if (!occDate || date !== initialDate) patch.date = date || undefined
    const scoped =
      !!task.recurrence && !!occDate &&
      (patch.title !== task.title || date !== initialDate || patch.start !== task.start || patch.end !== task.end)
    if (scoped) setPending(patch)
    else await updateTask(task.id, patch)
  }

  const applyScope = async (scope: Scope) => {
    const patch = pending
    setPending(undefined)
    if (!patch || !occDate) return
    const { date: _d, ...rest } = patch
    void _d
    const target = date || occDate
    if (scope === 'one') {
      const { original, single } = detachOccurrence(task, occDate)
      await updateTask(task.id, original)
      const created = await createTask({ ...single, ...patch, recurrence: undefined })
      selectTask(created.id)
      return
    }
    if (scope === 'following') {
      const split = moveFollowing(task, occDate, target)
      if (split) {
        await updateTask(task.id, split.original)
        const created = await createTask({ ...split.next, ...rest })
        selectTask(created.id)
        return
      }
    }
    // 'all' ya da ilk örnekten başlayan 'following': seri yerinde güncellenir ve kayar
    const shifted = shiftSeries({ ...task, ...rest }, dayDiff(occDate, target))
    // Formda elle girilen bitiş kuralı kaydırılmaz
    if (rest.recurrence && shifted.recurrence) shifted.recurrence = { ...shifted.recurrence, end: rest.recurrence.end }
    await updateTask(task.id, { ...rest, ...shifted })
    selectTask(task.id, target)
  }

  const remove = async (scope?: Scope) => {
    setAskDelete(false)
    if (!scope && needsDeleteScope(task, occDate)) { setAskDelete(true); return }
    await deleteWithScope(task, occDate, scope)
    selectTask(undefined)
  }

  const exportIcs = () => {
    const ics = taskToIcs(task, tags, new Date())
    downloadBlob(icsFileName(task.title), new Blob([ics], { type: 'text/calendar' }))
  }

  const addReminder = (m: number) => {
    if (!Number.isFinite(m) || m <= 0) return
    m = Math.max(1, Math.round(m))
    setReminders((r) => (r.includes(m) ? r : [...r, m].sort((a, b) => a - b)))
    setMenuOpen(false)
    setCustom('')
  }

  const addTag = async () => {
    const ids = await ensureTags([newTag.replace(/^#/, '')])
    setTagIds((cur) => [...new Set([...cur, ...ids])])
    setNewTag('')
  }

  return (
    <form className="task-detail card" onSubmit={(e) => { e.preventDefault(); void save() }} aria-label="Görev ayrıntısı">
      <div className="task-detail-head">
        {priority === 1 && <Stamp>YÜKSEK</Stamp>}
        <label>
          Başlık
          <input className="dashed-input" data-task-title value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>
      <div className="task-detail-grid">
        <label>Tarih<input type="date" className="dashed-input" aria-required={!!freq} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Başlangıç<input type="time" className="dashed-input" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label>Bitiş<input type="time" className="dashed-input" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <label>
          Öncelik
          <select className="dashed-input" value={priority ?? ''} onChange={(e) => setPriority(e.target.value ? (Number(e.target.value) as Priority) : undefined)}>
            <option value="">Yok</option>
            <option value="1">Yüksek</option>
            <option value="2">Orta</option>
            <option value="3">Düşük</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="quick-add-error">{error}</p>}
      <fieldset>
        <legend>Tekrar</legend>
        <select aria-label="Tekrar sıklığı" className="dashed-input" value={freq} onChange={(e) => setFreq(e.target.value as Recurrence['freq'] | '')}>
          <option value="">Tekrarlanmaz</option>
          <option value="daily">Her gün</option>
          <option value="weekly">Her hafta</option>
          <option value="monthly">Her ay</option>
          <option value="yearly">Her yıl</option>
        </select>
        {freq && (
          <>
            {' '}
            <select aria-label="Tekrar bitişi" className="dashed-input" value={endType} onChange={(e) => setEndType(e.target.value as Recurrence['end']['type'])}>
              <option value="never">Hiç bitmez</option>
              <option value="until">Tarihe kadar</option>
              <option value="count">Sayı kadar</option>
            </select>
            {endType === 'until' && <input type="date" aria-label="Bitiş tarihi" className="dashed-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
            {endType === 'count' && <input type="number" min={1} aria-label="Tekrar sayısı" className="dashed-input" value={endCount} onChange={(e) => setEndCount(Number(e.target.value))} />}
          </>
        )}
      </fieldset>

      <fieldset>
        <legend>Etiketler</legend>
        {tagIds.map((id) => {
          const t = tags.find((x) => x.id === id)
          if (!t) return null
          return (
            <span key={id} className="tag-edit">
              <span className="chip" style={{ background: t.color, color: 'var(--paper)' }}>#{t.name}</span>
              <button type="button" aria-label={`Etiketi kaldır: ${t.name}`} className="chip" onClick={() => setTagIds(tagIds.filter((x) => x !== id))}>×</button>
              <span role="group" aria-label={`Renk: ${t.name}`} className="color-picker">
                {TAG_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Renk ${c}`}
                    aria-pressed={t.color === c}
                    className="color-swatch"
                    style={{ background: c, outline: t.color === c ? '2px solid var(--accent)' : undefined }}
                    onClick={() => void db.tags.update(t.id, { color: c, updatedAt: Date.now() })}
                  />
                ))}
              </span>
            </span>
          )
        })}
        <input className="dashed-input" aria-label="Yeni etiket" placeholder="#etiket" value={newTag} onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addTag() } }} />
      </fieldset>

      <fieldset>
        <legend>Hatırlatmalar</legend>
        {reminders.map((m) => (
          <span key={m} className="chip">
            ⏰ {reminderLabel(m)}{' '}
            <button type="button" aria-label={`Hatırlatmayı kaldır: ${reminderLabel(m)}`} onClick={() => setReminders(reminders.filter((x) => x !== m))}>×</button>
          </span>
        ))}{' '}
        <button type="button" className="chip" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>+ ekle</button>
        {menuOpen && (
          <div className="reminder-menu card" role="menu">
            {PRESETS.map(([m, l]) => (
              <button key={m} type="button" role="menuitem" className="btn" onClick={() => addReminder(m)}>{l}</button>
            ))}
            <label>
              Özel (dakika)
              <input type="number" min={1} className="dashed-input" value={custom} onChange={(e) => setCustom(e.target.value)} />
            </label>
            <button type="button" className="btn" onClick={() => addReminder(Number(custom))}>Özel ekle</button>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>Alt görevler</legend>
        {subtasks.map((s) => (
          <div key={s.id}>
            <label>
              <input type="checkbox" checked={s.done} onChange={() => setSubtasks(subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} />{' '}
              <span style={s.done ? { textDecoration: 'line-through' } : undefined}>{s.title}</span>
            </label>{' '}
            <button type="button" aria-label={`Alt görevi sil: ${s.title}`} onClick={() => setSubtasks(subtasks.filter((x) => x.id !== s.id))}>×</button>
          </div>
        ))}
        <input className="dashed-input" aria-label="Yeni alt görev" placeholder="Alt görev ekle" value={newSub} onChange={(e) => setNewSub(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (newSub.trim()) setSubtasks([...subtasks, { id: crypto.randomUUID(), title: newSub.trim(), done: false }])
              setNewSub('')
            }
          }} />
      </fieldset>

      <label>Not<textarea className="dashed-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>

      <div className="task-detail-actions">
        <button type="submit" className="btn btn-primary">Kaydet</button>
        <button type="button" className="btn" onClick={() => void remove()}>Sil</button>
        <button type="button" className="btn" disabled={!task.date} onClick={exportIcs}>📆 Telefon takvimine ekle (.ics)</button>
      </div>
      {pending && <ScopeDialog onChoose={(s) => void applyScope(s)} onCancel={() => setPending(undefined)} />}
      {askDelete && <ScopeDialog {...DELETE_SCOPE_TEXT} onChoose={(s) => void remove(s)} onCancel={() => setAskDelete(false)} />}
    </form>
  )
}
