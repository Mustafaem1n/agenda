import { db } from './db'
import type { Habit, ID, LocalDate, Meta, Note, Tag, Task } from './types'

/** Koyu, doygun tonlar; #efe3cb metni AA kontrastla taşır. */
export const TAG_COLORS = [
  '#7a2e2a', // kiremit
  '#1f2a44', // mürekkep
  '#2f5d50', // çam
  '#6b4a1e', // kahve
  '#5a3d6b', // patlıcan
  '#2c5f7a', // petrol
  '#7a5a12', // hardal
  '#4a5a2a', // zeytin
]

const now = () => Date.now()
const newId = (): ID => crypto.randomUUID()

export async function createTask(input: Partial<Task> & { title: string }): Promise<Task> {
  const ts = now()
  const task: Task = {
    tagIds: [],
    reminders: [],
    subtasks: [],
    note: '',
    completions: [],
    skipped: [],
    ...input,
    id: newId(),
    createdAt: ts,
    updatedAt: ts,
  }
  await db.tasks.add(task)
  return task
}

export async function updateTask(id: ID, patch: Partial<Task>): Promise<void> {
  await db.tasks.update(id, { ...patch, updatedAt: now() })
}

export async function deleteTask(id: ID): Promise<Task> {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(id)
    if (!task) throw new Error(`Görev bulunamadı: ${id}`)
    await db.tasks.delete(id)
    return task
  })
}

export async function restoreTask(task: Task): Promise<void> {
  await db.tasks.put(task)
}

export async function ensureTags(names: string[]): Promise<ID[]> {
  return db.transaction('rw', db.tags, async () => {
    const all = await db.tags.toArray()
    const byKey = new Map(all.map((t) => [t.name.toLocaleLowerCase('tr'), t]))
    let count = all.length
    const ids: ID[] = []
    for (const raw of names) {
      const name = raw.trim()
      if (!name) continue
      const key = name.toLocaleLowerCase('tr')
      let tag = byKey.get(key)
      if (!tag) {
        tag = {
          id: newId(),
          name,
          color: TAG_COLORS[count % TAG_COLORS.length],
          updatedAt: now(),
        } satisfies Tag
        count++
        await db.tags.add(tag)
        byKey.set(key, tag)
      }
      ids.push(tag.id)
    }
    return ids
  })
}

export async function createNote(input: Partial<Note> & { title: string }): Promise<Note> {
  const ts = now()
  const note: Note = {
    kind: 'free',
    pinned: false,
    tagIds: [],
    content: { type: 'doc', content: [] },
    ...input,
    id: newId(),
    createdAt: ts,
    updatedAt: ts,
  }
  await db.notes.add(note)
  return note
}

export async function updateNote(id: ID, patch: Partial<Note>): Promise<void> {
  await db.notes.update(id, { ...patch, updatedAt: now() })
}

export async function deleteNote(id: ID): Promise<void> {
  await db.notes.delete(id)
}

export async function getOrCreateDailyNote(date: LocalDate): Promise<Note> {
  return db.transaction('rw', db.notes, async () => {
    const existing = await db.notes.where('dailyDate').equals(date).first()
    if (existing) return existing
    return createNote({ title: date, kind: 'daily', dailyDate: date })
  })
}

export async function createHabit(
  input: Partial<Habit> & { name: string; emoji: string },
): Promise<Habit> {
  const ts = now()
  const habit: Habit = {
    target: { type: 'daily' },
    doneDates: [],
    ...input,
    id: newId(),
    createdAt: ts,
    updatedAt: ts,
  }
  await db.habits.add(habit)
  return habit
}

export async function toggleHabitDate(id: ID, date: LocalDate): Promise<void> {
  await db.transaction('rw', db.habits, async () => {
    const habit = await db.habits.get(id)
    if (!habit) return
    const doneDates = habit.doneDates.includes(date)
      ? habit.doneDates.filter((d) => d !== date)
      : [...habit.doneDates, date]
    await db.habits.update(id, { doneDates, updatedAt: now() })
  })
}

export async function getMeta<K extends Meta['key']>(key: K): Promise<Meta['value'] | undefined> {
  return (await db.meta.get(key))?.value
}

export async function setMeta(key: Meta['key'], value: Meta['value']): Promise<void> {
  await db.meta.put({ key, value })
}

/** Hatırlatmayı atomik olarak "al": yalnızca kazanan çağrı true döner (sekmeler arası tek sefer). */
export async function claimReminder(key: string, nowMs: number, missed = false): Promise<boolean> {
  return db.transaction('rw', db.reminderLog, async () => {
    const log = await db.reminderLog.get(key)
    if (!log) {
      await db.reminderLog.add({ key, firedAt: nowMs, ...(missed ? { missed: true } : {}) })
      return true
    }
    if (log.snoozedUntil !== undefined && log.snoozedUntil <= nowMs) {
      await db.reminderLog.update(key, { firedAt: nowMs, snoozedUntil: undefined, seenAt: undefined })
      return true
    }
    return false
  })
}

export async function snooze(key: string, minutes: number): Promise<void> {
  await db.reminderLog.update(key, { snoozedUntil: Date.now() + minutes * 60000 })
}

export async function markSeen(keys: string[]): Promise<void> {
  const ts = Date.now()
  await db.transaction('rw', db.reminderLog, async () => {
    for (const k of keys) await db.reminderLog.update(k, { seenAt: ts })
  })
}
