import { zipSync, strToU8 } from 'fflate'
import type { JSONContent } from '@tiptap/react'
import type { LocalDate, LocalTime, Note, Recurrence, Tag, Task } from '../db/types'
import { addDays, minutesOf, timeOf } from './dates'
import { noteFileName, toMarkdown, type LinkResolver } from './markdown'

const TZID = 'Europe/Istanbul'
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const enc = new TextEncoder()

const compactDate = (d: LocalDate) => d.replaceAll('-', '')
const compactTime = (t: LocalTime) => t.replace(':', '') + '00'
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')

/** 75 oktetlik satır katlama (UTF-8; karakter ortasından bölmez). */
function fold(line: string): string {
  if (enc.encode(line).length <= 75) return line
  const out: string[] = []
  let cur = ''
  let bytes = 0
  let limit = 75
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > limit) {
      out.push(cur)
      cur = ' '
      bytes = 1
      limit = 75
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n')
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TZID}`,
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:+0300',
  'TZOFFSETTO:+0300',
  'TZNAME:+03',
  'END:STANDARD',
  'END:VTIMEZONE',
]

function rrule(r: Recurrence, timed: boolean, startDate: LocalDate): string {
  const parts = [`FREQ=${r.freq.toUpperCase()}`]
  if (r.freq === 'weekly' && r.byWeekday?.length) parts.push(`BYDAY=${r.byWeekday.map((d) => DAYS[d - 1]).join(',')}`)
  if (r.freq === 'monthly') {
    const d = r.byMonthDay ?? Number(startDate.slice(8, 10))
    // Uygulama ay sonuna sıkıştırır (31 → kısa ayda son gün): BYSETPOS=-1 ile aynı davranış
    if (d >= 29) parts.push(`BYMONTHDAY=${Array.from({ length: d - 27 }, (_, i) => 28 + i).join(',')}`, 'BYSETPOS=-1')
    else if (r.byMonthDay) parts.push(`BYMONTHDAY=${d}`)
  }
  if (r.freq === 'yearly' && startDate.slice(5) === '02-29') parts.push('BYMONTH=2', 'BYMONTHDAY=28,29', 'BYSETPOS=-1')
  if (r.end.type === 'count') parts.push(`COUNT=${r.end.count}`)
  // Saatli etkinlikte UNTIL UTC olmalı: gün sonu 23:59:59 +03:00 = 20:59:59Z
  if (r.end.type === 'until') parts.push(`UNTIL=${compactDate(r.end.date)}${timed ? 'T205959Z' : ''}`)
  return `RRULE:${parts.join(';')}`
}

function eventLines(task: Task, tags: Tag[], now: Date): string[] {
  if (!task.date) return []
  const timed = !!task.start
  const dt = (d: LocalDate, t?: LocalTime) => (t ? `;TZID=${TZID}:${compactDate(d)}T${compactTime(t)}` : `;VALUE=DATE:${compactDate(d)}`)
  const l = ['BEGIN:VEVENT', `UID:${task.id}@ajanda`, `DTSTAMP:${stamp(now)}`, `DTSTART${dt(task.date, task.start)}`]
  if (timed) {
    let endDate = task.date
    let endTime = task.end
    if (!endTime) {
      const m = minutesOf(task.start!) + 60
      endTime = timeOf(m % 1440)
      if (m >= 1440) endDate = addDays(task.date, 1)
    }
    l.push(`DTEND${dt(endDate, endTime)}`)
  } else {
    l.push(`DTEND${dt(addDays(task.date, 1))}`)
  }
  if (task.recurrence) {
    l.push(rrule(task.recurrence, timed, task.date))
    if (task.skipped.length) {
      const vals = task.skipped.map((d) => (timed ? `${compactDate(d)}T${compactTime(task.start!)}` : compactDate(d)))
      l.push(`EXDATE${timed ? `;TZID=${TZID}` : ';VALUE=DATE'}:${vals.join(',')}`)
    }
  }
  l.push(`SUMMARY:${escapeText(task.title)}`)
  if (task.note) l.push(`DESCRIPTION:${escapeText(task.note)}`)
  const names = task.tagIds.map((id) => tags.find((t) => t.id === id)?.name).filter((n): n is string => !!n)
  if (names.length) l.push(`CATEGORIES:${names.map(escapeText).join(',')}`)
  for (const m of task.reminders) {
    // Tüm gün görevlerde uygulama hatırlatmayı 09:00'a göre kurar; .ics tetikleyicisi gece yarısına göredir.
    const rel = timed ? m : m - 540
    const trigger = rel > 0 ? `TRIGGER:-PT${rel}M` : `TRIGGER:PT${-rel}M`
    l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(task.title)}`, trigger, 'END:VALARM')
  }
  l.push('END:VEVENT')
  return l
}

function calendar(tasks: Task[], tags: Tag[], now: Date): string {
  const events = tasks.flatMap((t) => eventLines(t, tags, now))
  const hasTimed = tasks.some((t) => t.date && t.start)
  const all = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ajanda//TR', 'CALSCALE:GREGORIAN', ...(hasTimed ? VTIMEZONE : []), ...events, 'END:VCALENDAR']
  return all.map(fold).join('\r\n') + '\r\n'
}

export function taskToIcs(task: Task, tags: Tag[], now: Date = new Date()): string {
  return calendar([task], tags, now)
}

export function calendarToIcs(tasks: Task[], tags: Tag[], now: Date): string {
  return calendar(tasks, tags, now)
}

export function icsFileName(title: string): string {
  const slug = title
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'gorev'}.ics`
}

export function notesZip(notes: Note[], resolve: LinkResolver): Promise<Blob> {
  const files: Record<string, Uint8Array> = {}
  const used = new Set<string>() // küçük harfe indirgenmiş
  for (const n of notes) {
    const base = noteFileName(n).replace(/\.md$/, '')
    let name = `${base}.md`
    for (let i = 2; used.has(name.toLocaleLowerCase('tr')); i++) name = `${base}-${i}.md`
    used.add(name.toLocaleLowerCase('tr'))
    files[name] = strToU8(toMarkdown(n.content as JSONContent, resolve))
  }
  return Promise.resolve(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }))
}
