import type { ReminderLog, Task } from '../db/types'
import { claimReminder } from '../db/repo'
import { db } from '../db/db'
import { dueReminders, fireTime, isMissed, reminderKey } from './reminders'

const mk = (o: Partial<Task>): Task => ({
  id: 't1', title: 'Spor', tagIds: [], reminders: [30], subtasks: [], note: '', completions: [], skipped: [],
  createdAt: 0, updatedAt: 0, ...o,
})
const now = new Date(2026, 11, 16, 19, 31)

describe('reminders', () => {
  it('fireTime', () => {
    expect(fireTime(mk({ start: '14:00' }), '2026-12-16', 30)).toEqual(new Date(2026, 11, 16, 13, 30))
    expect(fireTime(mk({}), '2026-12-16', 1440)).toEqual(new Date(2026, 11, 15, 9, 0))
  })
  it('vadesi gelen döner, logda varsa boş', () => {
    const t = mk({ date: '2026-12-16', start: '20:00' })
    expect(dueReminders([t], [], now)).toHaveLength(1)
    const log: ReminderLog = { key: reminderKey('t1', '2026-12-16', 30, '20:00'), firedAt: 1 }
    expect(dueReminders([t], [log], now)).toEqual([])
  })
  it('snoozedUntil geçtiyse tekrar döner, geçmediyse dönmez', () => {
    const t = mk({ date: '2026-12-16', start: '20:00' })
    const key = reminderKey('t1', '2026-12-16', 30, '20:00')
    expect(dueReminders([t], [{ key, firedAt: 1, snoozedUntil: now.getTime() - 1 }], now)).toHaveLength(1)
    expect(dueReminders([t], [{ key, firedAt: 1, snoozedUntil: now.getTime() + 1 }], now)).toEqual([])
  })
  it('tamamlanmış ve henüz vadesi gelmemiş örnek dönmez', () => {
    expect(dueReminders([mk({ date: '2026-12-16', start: '20:00', completedAt: 1 })], [], now)).toEqual([])
    expect(dueReminders([mk({ date: '2026-12-16', start: '21:00' })], [], now)).toEqual([])
  })
  it('çaldıktan sonra saat değişirse yeniden çalar', () => {
    const t = mk({ date: '2026-12-16', start: '20:00' })
    const old: ReminderLog = { key: reminderKey('t1', '2026-12-16', 30, '19:00'), firedAt: 1 }
    expect(dueReminders([t], [old], now)).toHaveLength(1)
    expect(dueReminders([mk({ date: '2026-12-16' })], [{ key: reminderKey('t1', '2026-12-16', 30, undefined), firedAt: 1 }], now)).toEqual([])
  })
  it('7 günden eski yok sayılır', () => {
    expect(dueReminders([mk({ date: '2026-12-01', start: '20:00' })], [], now)).toEqual([])
  })
  it('tekrarlı görevin bugünkü örneği', () => {
    const t = mk({ date: '2026-12-10', start: '20:00', recurrence: { freq: 'daily', end: { type: 'never' } } })
    const keys = dueReminders([t], [], now).map((r) => r.key)
    expect(keys).toContain('t1|2026-12-16|30|20:00')
  })
  it('isMissed', () => {
    const [r] = dueReminders([mk({ date: '2026-12-16', start: '20:00' })], [], now)
    expect(isMissed(r, new Date(2026, 11, 16, 19, 40))).toBe(true)
    expect(isMissed(r, new Date(2026, 11, 16, 19, 0))).toBe(false)
  })
  it('yarışan iki claim: tek kazanan; snooze sonrası tekrar alınabilir', async () => {
    await db.reminderLog.clear()
    const res = await Promise.all([claimReminder('k', 1000), claimReminder('k', 1000)])
    expect(res.filter(Boolean)).toHaveLength(1)
    await db.reminderLog.update('k', { snoozedUntil: 2000 })
    expect(await claimReminder('k', 1500)).toBe(false)
    expect(await claimReminder('k', 2000)).toBe(true)
    expect((await db.reminderLog.get('k'))?.snoozedUntil).toBeUndefined()
  })
})
