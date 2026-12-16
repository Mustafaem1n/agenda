import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  createTask, updateTask, deleteTask, restoreTask, ensureTags,
  getOrCreateDailyNote, createHabit, toggleHabitDate, getMeta, setMeta,
  createNote, updateNote, deleteNote,
} from './repo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('tasks', () => {
  it('createTask fills defaults', async () => {
    const t = await createTask({ title: 'Süt al' })
    expect(t.reminders).toEqual([])
    expect(t.completions).toEqual([])
    expect(t.skipped).toEqual([])
    expect(t.tagIds).toEqual([])
    expect(t.subtasks).toEqual([])
    expect(t.note).toBe('')
    expect(t.createdAt).toBe(t.updatedAt)
    expect(await db.tasks.get(t.id)).toEqual(t)
  })

  it('updateTask bumps updatedAt', async () => {
    const t = await createTask({ title: 'a' })
    await new Promise((r) => setTimeout(r, 5))
    await updateTask(t.id, { title: 'b' })
    const got = await db.tasks.get(t.id)
    expect(got?.title).toBe('b')
    expect(got!.updatedAt).toBeGreaterThan(t.updatedAt)
  })

  it('deleteTask + restoreTask round-trips', async () => {
    const t = await createTask({ title: 'a' })
    const removed = await deleteTask(t.id)
    expect(await db.tasks.get(t.id)).toBeUndefined()
    await restoreTask(removed)
    expect(await db.tasks.get(t.id)).toEqual(t)
  })
})

describe('tags', () => {
  it('ensureTags dedupes case-insensitively with Turkish locale', async () => {
    const ids = await ensureTags(['iş', 'İş', 'sağlık'])
    expect(ids).toHaveLength(3)
    expect(ids[0]).toBe(ids[1])
    expect(new Set(ids).size).toBe(2)
    expect(await db.tags.count()).toBe(2)
    expect(await ensureTags(['İŞ'])).toEqual([ids[0]])
  })

  it('assigns palette colors in order', async () => {
    await ensureTags(['a', 'b'])
    const tags = await db.tags.toArray()
    expect(new Set(tags.map((t) => t.color)).size).toBe(2)
  })
})

describe('notes', () => {
  it('getOrCreateDailyNote returns same note twice', async () => {
    const a = await getOrCreateDailyNote('2026-12-16')
    const b = await getOrCreateDailyNote('2026-12-16')
    expect(b.id).toBe(a.id)
    expect(a.kind).toBe('daily')
    expect(await db.notes.count()).toBe(1)
  })

  it('create/update/delete note', async () => {
    const n = await createNote({ title: 'x' })
    expect(n.kind).toBe('free')
    expect(n.pinned).toBe(false)
    await updateNote(n.id, { pinned: true })
    expect((await db.notes.get(n.id))?.pinned).toBe(true)
    await deleteNote(n.id)
    expect(await db.notes.get(n.id)).toBeUndefined()
  })
})

describe('habits and meta', () => {
  it('toggleHabitDate adds and removes', async () => {
    const h = await createHabit({ name: 'Su', emoji: '💧' })
    await toggleHabitDate(h.id, '2026-12-16')
    expect((await db.habits.get(h.id))?.doneDates).toEqual(['2026-12-16'])
    await toggleHabitDate(h.id, '2026-12-16')
    expect((await db.habits.get(h.id))?.doneDates).toEqual([])
  })

  it('meta get/set', async () => {
    expect(await getMeta('lastBackupAt')).toBeUndefined()
    await setMeta('lastBackupAt', 123)
    expect(await getMeta('lastBackupAt')).toBe(123)
  })
})
