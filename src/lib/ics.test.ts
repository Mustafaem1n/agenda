import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { Note, Tag, Task } from '../db/types'
import { calendarToIcs, icsFileName, notesZip, taskToIcs } from './ics'

const now = new Date(Date.UTC(2026, 11, 16, 9, 30, 15))
const task = (over: Partial<Task> = {}): Task => ({
  id: 'abc', title: 'Toplantı', date: '2026-12-16', tagIds: [], reminders: [], subtasks: [], note: '', completions: [], skipped: [], createdAt: 1, updatedAt: 1, ...over,
})
const unfold = (s: string) => s.replace(/\r\n /g, '')
const lines = (s: string) => unfold(s).split('\r\n')

describe('taskToIcs', () => {
  it('saatli görev: TZID, DTEND = bitiş, UID, DTSTAMP, PRODID, VTIMEZONE', () => {
    const ics = taskToIcs(task({ start: '14:00', end: '15:30' }), [], now)
    const l = lines(ics)
    expect(l[0]).toBe('BEGIN:VCALENDAR')
    expect(l).toContain('PRODID:-//Ajanda//TR')
    expect(l).toContain('VERSION:2.0')
    expect(l).toContain('DTSTART;TZID=Europe/Istanbul:20261216T140000')
    expect(l).toContain('DTEND;TZID=Europe/Istanbul:20261216T153000')
    expect(l).toContain('UID:abc@ajanda')
    expect(l).toContain('DTSTAMP:20261216T093015Z')
    expect(l).toContain('SUMMARY:Toplantı')
    expect(l).toContain('BEGIN:VTIMEZONE')
    expect(l).toContain('TZID:Europe/Istanbul')
    expect(l).toContain('TZOFFSETFROM:+0300')
    expect(l).toContain('TZOFFSETTO:+0300')
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
  it('bitişsiz saatli görev 60 dk sürer (gece yarısını aşarsa ertesi gün)', () => {
    expect(lines(taskToIcs(task({ start: '14:00' }), [], now))).toContain('DTEND;TZID=Europe/Istanbul:20261216T150000')
    expect(lines(taskToIcs(task({ start: '23:30' }), [], now))).toContain('DTEND;TZID=Europe/Istanbul:20261217T003000')
  })
  it('tüm gün: VALUE=DATE ve DTEND ertesi gün, VTIMEZONE yok', () => {
    const l = lines(taskToIcs(task(), [], now))
    expect(l).toContain('DTSTART;VALUE=DATE:20261216')
    expect(l).toContain('DTEND;VALUE=DATE:20261217')
    expect(l).not.toContain('BEGIN:VTIMEZONE')
  })
  it('RRULE: haftalık Salı, count, until, aylık', () => {
    const t = (r: Task['recurrence'], extra: Partial<Task> = {}) => lines(taskToIcs(task({ recurrence: r, ...extra }), [], now))
    expect(t({ freq: 'weekly', byWeekday: [2], end: { type: 'never' } })).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU')
    expect(t({ freq: 'weekly', byWeekday: [2, 7], end: { type: 'count', count: 3 } })).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU,SU;COUNT=3')
    expect(t({ freq: 'monthly', byMonthDay: 1, end: { type: 'never' } })).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=1')
    expect(t({ freq: 'daily', end: { type: 'until', date: '2027-01-05' } })).toContain('RRULE:FREQ=DAILY;UNTIL=20270105')
    expect(t({ freq: 'daily', end: { type: 'until', date: '2027-01-05' } }, { start: '09:00' })).toContain('RRULE:FREQ=DAILY;UNTIL=20270105T205959Z')
  })
  it('atlanan tarihler EXDATE (DTSTART ile aynı değer tipi)', () => {
    const rec = { freq: 'daily', end: { type: 'never' } } as const
    expect(lines(taskToIcs(task({ recurrence: rec, skipped: ['2026-12-18', '2026-12-19'] }), [], now))).toContain('EXDATE;VALUE=DATE:20261218,20261219')
    expect(lines(taskToIcs(task({ recurrence: rec, start: '09:00', skipped: ['2026-12-18'] }), [], now))).toContain('EXDATE;TZID=Europe/Istanbul:20261218T090000')
  })
  it('hatırlatma VALARM', () => {
    const l = lines(taskToIcs(task({ start: '14:00', reminders: [30] }), [], now))
    expect(l).toContain('BEGIN:VALARM')
    expect(l).toContain('TRIGGER:-PT30M')
    expect(l).toContain('ACTION:DISPLAY')
    expect(l).toContain('END:VALARM')
  })
  it('tüm gün görevde hatırlatma 09:00\'a göre', () => {
    const trig = (m: number) => lines(taskToIcs(task({ reminders: [m] }), [], now)).filter((x) => x.startsWith('TRIGGER'))
    expect(trig(10)).toEqual(['TRIGGER:PT530M'])
    expect(trig(1440)).toEqual(['TRIGGER:-PT900M'])
    expect(trig(540)).toEqual(['TRIGGER:PT0M'])
  })
  it('not DESCRIPTION, etiketler CATEGORIES', () => {
    const tags: Tag[] = [{ id: 't1', name: 'iş', color: '#000', updatedAt: 1 }, { id: 't2', name: 'ev', color: '#000', updatedAt: 1 }]
    const l = lines(taskToIcs(task({ note: 'merhaba', tagIds: ['t1', 't2', 'yok'] }), tags, now))
    expect(l).toContain('DESCRIPTION:merhaba')
    expect(l).toContain('CATEGORIES:iş,ev')
    expect(lines(taskToIcs(task(), [], now)).some((x) => x.startsWith('DESCRIPTION') || x.startsWith('CATEGORIES'))).toBe(false)
  })
  it('satırlar CRLF ile ayrılır', () => {
    const ics = taskToIcs(task(), [], now)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })
  it('metin kaçışları: \\ ; , ve satır sonu', () => {
    const l = taskToIcs(task({ title: 'a,b;c\\d', note: 'x\ny' }), [], now)
    expect(l).toContain('SUMMARY:a\\,b\\;c\\\\d')
    expect(l).toContain('DESCRIPTION:x\\ny')
  })
  it('75 oktetten uzun satırlar katlanır; Türkçe karakterler 2 oktet sayılır, bölünmez', () => {
    const long = 'ğ'.repeat(100)
    const ics = taskToIcs(task({ title: long }), [], now)
    const raw = ics.split('\r\n')
    for (const line of raw) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(raw.some((x) => x.startsWith(' '))).toBe(true)
    expect(unfold(ics)).toContain(`SUMMARY:${long}`)
  })
  it('ay sonu sıkıştırma: aylık 31/29 ve 29 Şubat yıllık', () => {
    const r = (rec: Task['recurrence'], date = '2026-12-16') => lines(taskToIcs(task({ date, recurrence: rec }), [], now))
    expect(r({ freq: 'monthly', byMonthDay: 31, end: { type: 'never' } })).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1')
    expect(r({ freq: 'monthly', byMonthDay: 29, end: { type: 'never' } })).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1')
    expect(r({ freq: 'monthly', end: { type: 'never' } }, '2026-01-31')).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1')
    expect(r({ freq: 'yearly', end: { type: 'never' } }, '2028-02-29')).toContain('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1')
  })
  it('4 oktetlik emoji katlamada bölünmez', () => {
    const ics = taskToIcs(task({ title: '😀'.repeat(40) }), [], now)
    const raw = ics.split('\r\n')
    for (const line of raw) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(unfold(ics)).toContain(`SUMMARY:${'😀'.repeat(40)}`)
  })
  it('tarihsiz görev etkinlik üretmez', () => {
    expect(taskToIcs(task({ date: undefined }), [], now)).not.toContain('BEGIN:VEVENT')
  })
})

describe('calendarToIcs', () => {
  it('birden çok görev, tek VTIMEZONE, tarihsizler atlanır', () => {
    const ics = calendarToIcs([task({ id: 'a', start: '10:00' }), task({ id: 'b', start: '11:00' }), task({ id: 'c', date: undefined }), task({ id: 'd' })], [], now)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(ics.match(/BEGIN:VTIMEZONE/g)).toHaveLength(1)
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1)
  })
})

describe('icsFileName', () => {
  it('Türkçe başlıktan dosya adı', () => {
    expect(icsFileName('Çarşamba Toplantısı!')).toBe('carsamba-toplantisi.ics')
    expect(icsFileName('???')).toBe('gorev.ics')
  })
})

const readBuffer = (b: Blob) =>
  new Promise<ArrayBuffer>((res) => {
    const r = new FileReader()
    r.onload = () => res(r.result as ArrayBuffer)
    r.readAsArrayBuffer(b)
  })

describe('notesZip', () => {
  const n = (id: string, title: string, text: string): Note => ({
    id, title, kind: 'free', pinned: false, tagIds: [], createdAt: 1, updatedAt: 1,
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  })
  it('her not .md, yinelenen adlara -2, -3', async () => {
    const blob = await notesZip([n('1', 'Liste', 'bir'), n('2', 'Liste', 'iki'), n('3', 'Liste', 'üç')], { note: () => undefined, task: () => undefined })
    const files = unzipSync(new Uint8Array(await readBuffer(blob)))
    expect(Object.keys(files).sort()).toEqual(['Liste-2.md', 'Liste-3.md', 'Liste.md'])
    const ci = await notesZip([n('1', 'Liste', 'a'), n('2', 'liste', 'b')], { note: () => undefined, task: () => undefined })
    expect(Object.keys(unzipSync(new Uint8Array(await readBuffer(ci)))).sort()).toEqual(['Liste.md', 'liste-2.md'])
    expect(strFromU8(files['Liste.md'])).toBe('bir')
    expect(strFromU8(files['Liste-3.md'])).toBe('üç')
  })
})
