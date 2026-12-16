import { beforeEach, describe, expect, it } from 'vitest'
import { db, SCHEMA_VERSION } from '../db/db'
import { createNote, getMeta } from '../db/repo'
import type { Habit, Note, Tag, Task } from '../db/types'
import { daysSinceBackup, exportAll, importBackup, markBackedUp, mergeRecords, validateBackup, type BackupFile } from './backup'

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: id, tagIds: [], reminders: [], subtasks: [], note: '', completions: [], skipped: [], createdAt: 1, updatedAt: 1, ...over,
})
const tag = (id: string, name: string, updatedAt = 1): Tag => ({ id, name, color: '#000', updatedAt })
const note = (id: string, over: Partial<Note> = {}): Note => ({
  id, title: id, kind: 'free', pinned: false, tagIds: [], content: { type: 'doc', content: [] }, createdAt: 1, updatedAt: 1, ...over,
})
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, name: id, emoji: '✓', target: { type: 'daily' }, doneDates: [], createdAt: 1, updatedAt: 1, ...over,
})
const file = (over: Partial<BackupFile> = {}): BackupFile => ({
  app: 'ajanda', schemaVersion: SCHEMA_VERSION, exportedAt: 5, tasks: [], tags: [], notes: [], habits: [], ...over,
})

async function dump() {
  return { tasks: await db.tasks.toArray(), tags: await db.tags.toArray(), notes: await db.notes.toArray(), habits: await db.habits.toArray() }
}

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear(), db.notes.clear(), db.habits.clear(), db.meta.clear(), db.reminderLog.clear()])
})

describe('validateBackup', () => {
  it('JSON değilse not-json', () => {
    expect(validateBackup('{')).toEqual({ ok: false, error: 'not-json' })
  })
  it('app alanı yoksa not-ajanda', () => {
    expect(validateBackup('{"foo":1}')).toEqual({ ok: false, error: 'not-ajanda' })
    expect(validateBackup('[]')).toEqual({ ok: false, error: 'not-ajanda' })
    expect(validateBackup('null')).toEqual({ ok: false, error: 'not-ajanda' })
  })
  it('daha yeni şema sürümü newer-version', () => {
    expect(validateBackup(JSON.stringify(file({ schemaVersion: SCHEMA_VERSION + 1 })))).toEqual({ ok: false, error: 'newer-version' })
  })
  it('tasks dizi değilse invalid-shape', () => {
    expect(validateBackup(JSON.stringify({ ...file(), tasks: {} }))).toEqual({ ok: false, error: 'invalid-shape' })
  })
  it('tamsayı olmayan schemaVersion invalid-shape', () => {
    expect(validateBackup(JSON.stringify({ ...file(), schemaVersion: '1' }))).toEqual({ ok: false, error: 'invalid-shape' })
    expect(validateBackup(JSON.stringify({ ...file(), schemaVersion: 1.5 }))).toEqual({ ok: false, error: 'invalid-shape' })
  })
  it('kayıtlarda id/updatedAt/alan eksikse invalid-shape', () => {
    const bad = (f: object) => validateBackup(JSON.stringify(f))
    expect(bad({ ...file(), tasks: [{ ...task('a'), id: 3 }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), tasks: [{ ...task('a'), updatedAt: '1' }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), tasks: [{ ...task('a'), title: 5 }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), tasks: [{ ...task('a'), subtasks: null }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), tasks: [null] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), tags: [{ id: 'x', updatedAt: 1 }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), notes: [{ ...note('n'), createdAt: undefined }] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), habits: [habit('h', { target: { type: 'weekly', days: 9 } })] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), habits: [habit('h', { target: { type: 'weekly', days: 2.5 } })] })).toEqual({ ok: false, error: 'invalid-shape' })
    expect(bad({ ...file(), habits: [{ ...habit('h'), target: { type: 'monthly' } }] })).toEqual({ ok: false, error: 'invalid-shape' })
  })
  it('kullanıcı arayüzünü çökertecek kayıtlar invalid-shape ve db değişmez', async () => {
    await db.tasks.add(task('keep'))
    const before = await dump()
    const rec = { freq: 'daily', end: { type: 'never' } }
    const cases: Record<string, Partial<BackupFile>> = {
      'tarih biçimi': { tasks: [task('a', { date: '16.12.2026' })] },
      'saat biçimi': { tasks: [task('a', { start: '9:00' })] },
      'saat aralık dışı': { tasks: [task('a', { start: '25:99' })] },
      'dakika aralık dışı': { tasks: [task('a', { start: '10:00', end: '23:60' })] },
      'tekrar freq': { tasks: [task('a', { recurrence: { ...rec, freq: 'hourly' } as never })] },
      'tekrar end': { tasks: [task('a', { recurrence: { freq: 'daily', end: { type: 'count', count: 0 } } })] },
      'tekrar until': { tasks: [task('a', { recurrence: { freq: 'daily', end: { type: 'until' } as never } })] },
      'byWeekday': { tasks: [task('a', { recurrence: { freq: 'weekly', byWeekday: [8], end: { type: 'never' } } })] },
      'byMonthDay': { tasks: [task('a', { recurrence: { freq: 'monthly', byMonthDay: 32, end: { type: 'never' } } })] },
      'hatırlatma': { tasks: [task('a', { reminders: [-5] })] },
      'tagIds öğesi': { tasks: [task('a', { tagIds: [1 as never] })] },
      'completions tarihi': { tasks: [task('a', { completions: ['x'] })] },
      'subtask': { tasks: [task('a', { subtasks: [{ id: 's', title: 't' } as never] })] },
      'öncelik': { tasks: [task('a', { priority: 4 as never })] },
      'not kind': { notes: [note('n', { kind: 'x' as never })] },
      'not content': { notes: [note('n', { content: 'metin' })] },
      'not pinned': { notes: [note('n', { pinned: 'yes' as never })] },
      'daily dailyDate': { notes: [note('n', { kind: 'daily' })] },
      'etiket rengi': { tags: [{ id: 't', name: 'x', updatedAt: 1 } as never] },
      'alışkanlık doneDates': { habits: [habit('h', { doneDates: [5 as never] })] },
    }
    for (const [name, over] of Object.entries(cases)) {
      const r = validateBackup(JSON.stringify(file(over)))
      expect(r, name).toEqual({ ok: false, error: 'invalid-shape' })
    }
    expect(await dump()).toEqual(before)
  })
  it('geçerli dosyada özet döner', () => {
    const f = file({ tasks: [task('a'), task('b')], tags: [tag('t', 'x')], notes: [note('n')], habits: [habit('h', { target: { type: 'weekly', days: 3 } })] })
    const r = validateBackup(JSON.stringify(f))
    expect(r).toEqual({ ok: true, file: f, summary: { tasks: 2, notes: 1, habits: 1, tags: 1 } })
  })
  it('geçersiz dosya veritabanına dokunmaz', async () => {
    await db.tasks.add(task('keep'))
    const before = await dump()
    for (const text of ['{', '{"foo":1}', JSON.stringify({ ...file(), tasks: {} }), JSON.stringify(file({ schemaVersion: 99 }))]) {
      const r = validateBackup(text)
      expect(r.ok).toBe(false)
    }
    expect(await dump()).toEqual(before)
  })
})

describe('mergeRecords', () => {
  it('aynı id\'de yeni updatedAt kazanır, yalnız tarafta olanlar korunur', () => {
    const cur = [{ id: 'a', updatedAt: 5, v: 'cur' }, { id: 'b', updatedAt: 1, v: 'cur' }, { id: 'only-cur', updatedAt: 1, v: 'cur' }]
    const inc = [{ id: 'a', updatedAt: 3, v: 'inc' }, { id: 'b', updatedAt: 9, v: 'inc' }, { id: 'only-inc', updatedAt: 1, v: 'inc' }]
    const out = mergeRecords(cur, inc)
    expect(out.find((x) => x.id === 'a')?.v).toBe('cur')
    expect(out.find((x) => x.id === 'b')?.v).toBe('inc')
    expect(out.map((x) => x.id).sort()).toEqual(['a', 'b', 'only-cur', 'only-inc'])
  })
})

describe('importBackup', () => {
  it('overwrite sonrası db tam olarak dosya içeriği; meta ve reminderLog korunur', async () => {
    await db.tasks.bulkAdd([task('old1'), task('old2')])
    await db.tags.add(tag('told', 'eski'))
    await db.reminderLog.add({ key: 'k', firedAt: 1 })
    await db.meta.put({ key: 'lastBackupAt', value: 42 })
    const f = file({ tasks: [task('n1')], tags: [tag('tn', 'yeni')], notes: [note('nn')], habits: [habit('hh')] })
    await importBackup(f, 'overwrite')
    expect(await dump()).toEqual({ tasks: f.tasks, tags: f.tags, notes: f.notes, habits: f.habits })
    expect(await db.reminderLog.count()).toBe(1)
    expect(await getMeta('lastBackupAt')).toBe(42)
  })
  it('merge: yeni olan kazanır, mevcutlar korunur', async () => {
    await db.tasks.bulkAdd([task('a', { title: 'cur', updatedAt: 10 }), task('b', { title: 'cur', updatedAt: 1 }), task('c')])
    await importBackup(file({ tasks: [task('a', { title: 'inc', updatedAt: 5 }), task('b', { title: 'inc', updatedAt: 9 }), task('d')] }), 'merge')
    const all = await db.tasks.toArray()
    expect(all.map((t) => t.id).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(all.find((t) => t.id === 'a')?.title).toBe('cur')
    expect(all.find((t) => t.id === 'b')?.title).toBe('inc')
  })
  it('merge: aynı adlı farklı id\'li etiket mevcut olana yönlendirilir (ConstraintError yok)', async () => {
    await db.tags.add(tag('existing', 'İş'))
    const f = file({
      tags: [tag('incoming', 'iş')],
      tasks: [task('t', { tagIds: ['incoming', 'existing'] })],
      notes: [note('n', { tagIds: ['incoming'] })],
    })
    await importBackup(f, 'merge')
    expect((await db.tags.toArray()).map((t) => t.id)).toEqual(['existing'])
    expect((await db.tasks.get('t'))?.tagIds).toEqual(['existing'])
    expect((await db.notes.get('n'))?.tagIds).toEqual(['existing'])
  })
  it('overwrite: dosya içinde aynı adlı etiketler birleştirilir', async () => {
    const f = file({ tags: [tag('a', 'Ev'), tag('b', 'ev')], tasks: [task('t', { tagIds: ['b'] })] })
    await importBackup(f, 'overwrite')
    expect((await db.tags.toArray()).map((t) => t.id)).toEqual(['a'])
    expect((await db.tasks.get('t'))?.tagIds).toEqual(['a'])
  })
  it('merge: iki etiketin adı takas edilince unique indeks çakışmaz', async () => {
    await db.tags.bulkAdd([tag('A', 'x', 1), tag('B', 'y', 1)])
    await importBackup(file({ tags: [tag('A', 'y', 5), tag('B', 'x', 5)] }), 'merge')
    const all = await db.tags.toArray()
    expect(Object.fromEntries(all.map((t) => [t.id, t.name]))).toEqual({ A: 'y', B: 'x' })
  })
  it('hata olursa transaction geri alınır', async () => {
    await db.tasks.add(task('keep'))
    const bad = file({ tasks: [task('x'), { ...task('y'), id: undefined as unknown as string }] })
    await expect(importBackup(bad, 'overwrite')).rejects.toBeDefined()
    expect((await db.tasks.toArray()).map((t) => t.id)).toEqual(['keep'])
  })
})

describe('exportAll', () => {
  it('dosya adı, meta.lastBackupAt ve gidiş-dönüş', async () => {
    const f = file({ tasks: [task('a', { tagIds: ['t'] })], tags: [tag('t', 'x')], notes: [note('n')], habits: [habit('h')] })
    await importBackup(f, 'overwrite')
    const now = new Date(2026, 11, 16, 10, 0)
    const { fileName, data } = await exportAll(now)
    expect(fileName).toBe('ajanda-yedek-2026-12-16.json')
    expect(data.app).toBe('ajanda')
    expect(data.schemaVersion).toBe(SCHEMA_VERSION)
    expect(await getMeta('lastBackupAt')).toBe(now.getTime())
    await importBackup(data, 'overwrite')
    expect(await dump()).toEqual({ tasks: f.tasks, tags: f.tags, notes: f.notes, habits: f.habits })
  })
})

describe('boş içerikli not yedeği', () => {
  it('content null olan eski not geçerli sayılır', () => {
    const r = validateBackup(JSON.stringify(file({ notes: [note('n', { content: null })] })))
    expect(r.ok).toBe(true)
  })
  it('yazılmadan oluşturulan not dışa aktarılıp geri yüklenebilir', async () => {
    await createNote({ title: 'Boş not' })
    await createNote({ title: '2026-12-16', kind: 'daily', dailyDate: '2026-12-16' })
    const before = await dump()
    const { data } = await exportAll(new Date(2026, 11, 16, 10, 0))
    const r = validateBackup(JSON.stringify(data))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    await importBackup(r.file, 'overwrite')
    expect(await dump()).toEqual(before)
  })
})

describe('lastBackupAt damgası', () => {
  it('stamp:false ile yazılmaz; markBackedUp yazar', async () => {
    const now = new Date(2026, 11, 16)
    await exportAll(now, { stamp: false })
    expect(await getMeta('lastBackupAt')).toBeUndefined()
    await markBackedUp(now)
    expect(await getMeta('lastBackupAt')).toBe(now.getTime())
  })
})

describe('daysSinceBackup', () => {
  const now = new Date(2026, 11, 16, 12, 0)
  it('yedek yoksa undefined', () => expect(daysSinceBackup(undefined, now)).toBeUndefined())
  it('9 gün önce → 9', () => expect(daysSinceBackup(now.getTime() - 9 * 86400000, now)).toBe(9))
  it('aynı gün → 0', () => expect(daysSinceBackup(now.getTime() - 1000, now)).toBe(0))
})
