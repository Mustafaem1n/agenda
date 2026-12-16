import { db, SCHEMA_VERSION } from '../db/db'
import type { Habit, ID, Note, Tag, Task } from '../db/types'
import { toLocalDate } from './dates'

export interface BackupFile {
  app: 'ajanda'
  schemaVersion: number
  exportedAt: number
  tasks: Task[]
  tags: Tag[]
  notes: Note[]
  habits: Habit[]
}

export async function exportAll(now: Date): Promise<{ fileName: string; data: BackupFile }> {
  const data = await db.transaction('rw', db.tasks, db.tags, db.notes, db.habits, db.meta, async () => {
    const d: BackupFile = {
      app: 'ajanda',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: now.getTime(),
      tasks: await db.tasks.toArray(),
      tags: await db.tags.toArray(),
      notes: await db.notes.toArray(),
      habits: await db.habits.toArray(),
    }
    await db.meta.put({ key: 'lastBackupAt', value: now.getTime() })
    return d
  })
  return { fileName: `ajanda-yedek-${toLocalDate(now)}.json`, data }
}

export type ValidateResult =
  | { ok: true; file: BackupFile; summary: { tasks: number; notes: number; habits: number; tags: number } }
  | { ok: false; error: 'not-json' | 'not-ajanda' | 'newer-version' | 'invalid-shape' }

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown) => typeof v === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const isArr = (v: unknown) => Array.isArray(v)

function validRecord(r: unknown, withCreated: boolean, extra: (o: Obj) => boolean): boolean {
  if (!isObj(r)) return false
  if (!isStr(r.id) || !isNum(r.updatedAt)) return false
  if (withCreated && !isNum(r.createdAt)) return false
  return extra(r)
}

const validTask = (o: Obj) =>
  isStr(o.title) && isArr(o.tagIds) && isArr(o.reminders) && isArr(o.subtasks) && isArr(o.completions) && isArr(o.skipped)
const validTag = (o: Obj) => isStr(o.name) && isStr(o.color)
const validNote = (o: Obj) => isStr(o.title) && isArr(o.tagIds)
const validHabit = (o: Obj) => {
  if (!isStr(o.name) || !isArr(o.doneDates) || !isObj(o.target)) return false
  const t = o.target
  if (t.type === 'daily') return true
  return t.type === 'weekly' && Number.isInteger(t.days) && (t.days as number) >= 1 && (t.days as number) <= 7
}

/** Saf doğrulama: asla yazmaz. */
export function validateBackup(text: string): ValidateResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'not-json' }
  }
  if (!isObj(raw) || raw.app !== 'ajanda') return { ok: false, error: 'not-ajanda' }
  const v = raw.schemaVersion
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ok: false, error: 'invalid-shape' }
  if (v > SCHEMA_VERSION) return { ok: false, error: 'newer-version' }
  const { tasks, tags, notes, habits } = raw
  if (!isArr(tasks) || !isArr(tags) || !isArr(notes) || !isArr(habits)) return { ok: false, error: 'invalid-shape' }
  const okAll =
    (tasks as unknown[]).every((r) => validRecord(r, true, validTask)) &&
    (tags as unknown[]).every((r) => validRecord(r, false, validTag)) &&
    (notes as unknown[]).every((r) => validRecord(r, true, validNote)) &&
    (habits as unknown[]).every((r) => validRecord(r, true, validHabit))
  if (!okAll) return { ok: false, error: 'invalid-shape' }
  const file: BackupFile = {
    app: 'ajanda',
    schemaVersion: v,
    exportedAt: isNum(raw.exportedAt) ? (raw.exportedAt as number) : 0,
    tasks: tasks as Task[],
    tags: tags as Tag[],
    notes: notes as Note[],
    habits: habits as Habit[],
  }
  return { ok: true, file, summary: { tasks: file.tasks.length, notes: file.notes.length, habits: file.habits.length, tags: file.tags.length } }
}

export function mergeRecords<T extends { id: string; updatedAt: number }>(current: T[], incoming: T[]): T[] {
  const map = new Map(current.map((r) => [r.id, r]))
  for (const r of incoming) {
    const cur = map.get(r.id)
    if (!cur || r.updatedAt > cur.updatedAt) map.set(r.id, r)
  }
  return [...map.values()]
}

const nameKey = (t: Tag) => t.name.toLocaleLowerCase('tr')

/** Aynı ada (tr, büyük/küçük harf duyarsız) sahip etiketleri tek kayda indirir; `prefer` önce işlenir. */
function dedupeTags(tags: Tag[], prefer: Set<ID>): { kept: Tag[]; remap: Map<ID, ID> } {
  const ordered = [...tags.filter((t) => prefer.has(t.id)), ...tags.filter((t) => !prefer.has(t.id))]
  const byName = new Map<string, Tag>()
  const remap = new Map<ID, ID>()
  for (const t of ordered) {
    const hit = byName.get(nameKey(t))
    if (hit) remap.set(t.id, hit.id)
    else byName.set(nameKey(t), t)
  }
  return { kept: [...byName.values()], remap }
}

function remapIds<T extends { tagIds: ID[] }>(rows: T[], remap: Map<ID, ID>): T[] {
  if (remap.size === 0) return rows
  return rows.map((r) => ({ ...r, tagIds: [...new Set(r.tagIds.map((id) => remap.get(id) ?? id))] }))
}

export async function importBackup(file: BackupFile, mode: 'merge' | 'overwrite'): Promise<void> {
  await db.transaction('rw', db.tasks, db.tags, db.notes, db.habits, async () => {
    let tasks = file.tasks
    let notes = file.notes
    let habits = file.habits
    let tags: Tag[]
    let removedTagIds: ID[] = []
    if (mode === 'overwrite') {
      const d = dedupeTags(file.tags, new Set())
      tags = d.kept
      tasks = remapIds(tasks, d.remap)
      notes = remapIds(notes, d.remap)
      await Promise.all([db.tasks.clear(), db.tags.clear(), db.notes.clear(), db.habits.clear()])
    } else {
      const [curTasks, curTags, curNotes, curHabits] = await Promise.all([db.tasks.toArray(), db.tags.toArray(), db.notes.toArray(), db.habits.toArray()])
      const mergedTags = mergeRecords(curTags, file.tags)
      // Mevcut etiketlerden adı değişmemiş olanlar öncelikli kalır
      const curById = new Map(curTags.map((t) => [t.id, t]))
      const stable = new Set(mergedTags.filter((t) => curById.get(t.id)?.name === t.name).map((t) => t.id))
      const d = dedupeTags(mergedTags, stable)
      tags = d.kept
      removedTagIds = [...d.remap.keys()].filter((id) => curById.has(id))
      tasks = remapIds(mergeRecords(curTasks, file.tasks), d.remap)
      notes = remapIds(mergeRecords(curNotes, file.notes), d.remap)
      habits = mergeRecords(curHabits, file.habits)
    }
    if (removedTagIds.length) await db.tags.bulkDelete(removedTagIds)
    await db.tags.bulkPut(tags)
    await db.tasks.bulkPut(tasks)
    await db.notes.bulkPut(notes)
    await db.habits.bulkPut(habits)
  })
}

export function daysSinceBackup(lastBackupAt: number | undefined, now: Date): number | undefined {
  if (lastBackupAt === undefined) return undefined
  return Math.max(0, Math.floor((now.getTime() - lastBackupAt) / 86400000))
}
