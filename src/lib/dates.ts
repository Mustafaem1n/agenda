import { format, getISOWeek } from 'date-fns'
import { tr } from 'date-fns/locale'
import type { LocalDate, LocalTime } from '../db/types'

const pad = (n: number) => String(n).padStart(2, '0')

function parts(date: LocalDate): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

/** Yerel takvim gününü 'YYYY-MM-DD' olarak verir (UTC'ye çevirmez). */
export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromLocal(date: LocalDate, time?: LocalTime): Date {
  const [y, m, d] = parts(date)
  const [hh, mm] = time ? time.split(':').map(Number) : [0, 0]
  return new Date(y, m - 1, d, hh, mm, 0, 0)
}

export function addDays(date: LocalDate, n: number): LocalDate {
  const [y, m, d] = parts(date)
  return toLocalDate(new Date(y, m - 1, d + n))
}

/** a'dan b'ye takvim günü farkı (yaz saati geçişlerinden etkilenmez). */
export function dayDiff(a: LocalDate, b: LocalDate): number {
  return Math.round((fromLocal(b).getTime() - fromLocal(a).getTime()) / 86400000)
}

export function weekStart(date: LocalDate): LocalDate {
  const [y, m, d] = parts(date)
  const dow = new Date(y, m - 1, d).getDay() // 0=Paz
  return addDays(date, -((dow + 6) % 7))
}

export function isoWeek(date: LocalDate): number {
  return getISOWeek(fromLocal(date))
}

/** Pazartesi başlayan ay ızgarası; en az 5, en çok 6 satır. */
export function monthGrid(year: number, month0: number): LocalDate[][] {
  const first = toLocalDate(new Date(year, month0, 1))
  const start = weekStart(first)
  const daysInMonth = new Date(year, month0 + 1, 0).getDate()
  const offset = (new Date(year, month0, 1).getDay() + 6) % 7
  const rows = Math.max(5, Math.ceil((offset + daysInMonth) / 7))
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => addDays(start, r * 7 + c)),
  )
}

export function formatTR(date: LocalDate): string {
  const [y, m, d] = parts(date)
  return `${pad(d)}.${pad(m)}.${y}`
}

export function formatLongTR(date: LocalDate): string {
  return format(fromLocal(date), 'EEEE d MMMM yyyy', { locale: tr }).replace(/^./, (c) =>
    c.toLocaleUpperCase('tr-TR'),
  )
}

export function minutesOf(t: LocalTime): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function timeOf(min: number): LocalTime {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}
