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

export async function markBackedUp(now: Date): Promise<void> {
  await db.meta.put({ key: 'lastBackupAt', value: now.getTime() })
}

/** `stamp: false` ile lastBackupAt yazılmaz (indirme başarılı olunca markBackedUp çağrılır). */
export async function exportAll(now: Date, opts: { stamp?: boolean } = {}): Promise<{ fileName: string; data: BackupFile }> {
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
    if (opts.stamp !== false) await db.meta.put({ key: 'lastBackupAt', value: now.getTime() })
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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const isDate = (v: unknown) => typeof v === 'string' && DATE_RE.test(v)
const isTime = (v: unknown) => typeof v === 'string' && TIME_RE.test(v)
const optional = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || ok(v)
const allOf = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.every(ok)
const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

function validRecurrence(r: unknown): boolean {
  if (!isObj(r) || !['daily', 'weekly', 'monthly', 'yearly'].includes(r.freq as string)) return false
  if (!optional(r.byWeekday, (x) => allOf(x, (d) => isInt(d, 1, 7)))) return false
  if (!optional(r.byMonthDay, (x) => isInt(x, 1, 31))) return false
  const e = r.end
  if (!isObj(e)) return false
  if (e.type === 'never') return true
  if (e.type === 'until') return isDate(e.date)
  return e.type === 'count' && Number.isInteger(e.count) && (e.count as number) > 0
}

const validSubtask = (s: unknown) => isObj(s) && isStr(s.id) && isStr(s.title) && typeof s.done === 'boolean'

const validTask = (o: Obj) =>
  isStr(o.title) &&
  optional(o.date, isDate) && optional(o.start, isTime) && optional(o.end, isTime) &&
  allOf(o.tagIds, isStr) && allOf(o.completions, isDate) && allOf(o.skipped, isDate) &&
  allOf(o.reminders, (x) => isNum(x) && (x as number) >= 0) &&
  allOf(o.subtasks, validSubtask) &&
  optional(o.priority, (x) => x === 1 || x === 2 || x === 3) &&
  optional(o.recurrence, validRecurrence) &&
  optional(o.note, isStr) &&
  optional(o.completedAt, isNum)
const validTag = (o: Obj) => isStr(o.name) && isStr(o.color)
const validNote = (o: Obj) =>
  isStr(o.title) && allOf(o.tagIds, isStr) &&
  ['free', 'list', 'daily'].includes(o.kind as string) &&
  typeof o.pinned === 'boolean' &&
  (o.content === null || isObj(o.content)) &&
  (o.kind !== 'daily' || isDate(o.dailyDate)) && optional(o.dailyDate, isDate)
const validHabit = (o: Obj) => {
  if (!isStr(o.name) || !allOf(o.doneDates, isDate) || !isObj(o.target)) return false
  const t = o.target
  if (t.type === 'daily') return true
  return t.type === 'weekly' && isInt(t.days, 1, 7)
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
      // Silinen/yeniden adlandırılan mevcut etiketler bulkPut'tan önce silinir (unique ad indeksi, takaslar)
      removedTagIds = [...curById.keys()].filter((id) => !stable.has(id) || !tags.some((t) => t.id === id))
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
