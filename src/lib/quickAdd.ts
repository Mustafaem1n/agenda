import type { LocalDate, LocalTime, Priority, Recurrence } from '../db/types'
import { addDays, formatTR, fromLocal, minutesOf, toLocalDate } from './dates'

export type Chip = {
  kind: 'date' | 'time' | 'tag' | 'priority' | 'recurrence' | 'reminder' | 'note'
  label: string
  muted?: boolean
}

export interface ParsedQuickAdd {
  kind: 'task' | 'note'
  title: string
  date?: LocalDate
  start?: LocalTime
  end?: LocalTime
  tags: string[]
  priority?: Priority
  recurrence?: Recurrence
  reminders: number[]
  warnings: ('reminder-needs-date')[]
  chips: Chip[]
}

const lc = (s: string) => s.toLocaleLowerCase('tr')

const WEEKDAYS: Record<string, number> = {
  pazartesi: 1, pzt: 1,
  salı: 2, sal: 2,
  çarşamba: 3, çar: 3,
  perşembe: 4, per: 4,
  cuma: 5, cum: 5,
  cumartesi: 6, cmt: 6,
  pazar: 7, paz: 7,
}
const WEEKDAY_LABEL = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
const PRIORITY_LABEL: Record<Priority, string> = { 1: 'Yüksek', 2: 'Orta', 3: 'Düşük' }

const pad = (n: number) => String(n).padStart(2, '0')
const daysIn = (y: number, m1: number) => new Date(y, m1, 0).getDate()
const validYMD = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m)
const ymd = (y: number, m: number, d: number): LocalDate => `${y}-${pad(m)}-${pad(d)}`
const weekdayOf = (date: LocalDate) => ((fromLocal(date).getDay() + 6) % 7) + 1

function parseHM(h: string, m: string): LocalTime | undefined {
  const hh = Number(h)
  const mm = Number(m)
  if (hh > 23 || mm > 59) return undefined
  return `${pad(hh)}:${pad(mm)}`
}

/** Saat veya saat aralığı; aksi halde undefined. */
function parseTime(tok: string): { start: LocalTime; end?: LocalTime } | undefined {
  let m = /^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?$/.exec(tok)
  if (m) {
    const start = parseHM(m[1], m[2])
    if (!start) return undefined
    if (m[3] === undefined) return { start }
    const end = parseHM(m[3], m[4])
    if (!end || minutesOf(end) <= minutesOf(start)) return undefined
    return { start, end }
  }
  m = /^(\d{1,2})\.(\d{2})$/.exec(tok)
  if (m && Number(m[2]) >= 13 && Number(m[2]) <= 59) {
    const start = parseHM(m[1], m[2])
    return start ? { start } : undefined
  }
  return undefined
}

/** GG.AA veya GG.AA.YYYY; ikinci kısım 1–12 olmalı. */
function parseDateToken(tok: string, today: LocalDate): { date: LocalDate; explicitYear: boolean } | undefined {
  const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(tok)
  if (!m) return undefined
  const d = Number(m[1])
  const mo = Number(m[2])
  if (mo < 1 || mo > 12) return undefined
  if (m[3] !== undefined) {
    const y = Number(m[3])
    return validYMD(y, mo, d) ? { date: ymd(y, mo, d), explicitYear: true } : undefined
  }
  const y0 = Number(today.slice(0, 4))
  for (let y = y0; y <= y0 + 8; y++) {
    if (validYMD(y, mo, d) && ymd(y, mo, d) >= today) return { date: ymd(y, mo, d), explicitYear: false }
  }
  return undefined
}

function reminderLabel(min: number): string {
  if (min % 1440 === 0) return `${min / 1440} gün önce`
  if (min % 60 === 0) return `${min / 60} saat önce`
  return `${min} dk önce`
}

export function parseQuickAdd(input: string, now: Date): ParsedQuickAdd {
  const today = toLocalDate(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const todayWd = weekdayOf(today)
  let tokens = input.trim().split(/\s+/).filter(Boolean)

  const out: ParsedQuickAdd = { kind: 'task', title: '', tags: [], reminders: [], warnings: [], chips: [] }
  const chips: Chip[] = []
  const title: string[] = []

  if (tokens[0] === 'N' || tokens[0] === 'n') {
    out.kind = 'note'
    chips.push({ kind: 'note', label: '✎ Not' })
    tokens = tokens.slice(1)
  }
  const low = tokens.map(lc)

  // Geçiş 1: tekrar ifadesi (çok kelimeli).
  let recIdx = -1
  let recLen = 0
  let recChipLabel = ''
  for (let i = 0; i < tokens.length - 1 && !out.recurrence; i++) {
    if (low[i] !== 'her') continue
    const nx = low[i + 1]
    if (nx === 'gün') {
      out.recurrence = { freq: 'daily', end: { type: 'never' } }
      recChipLabel = 'Her gün'
      recLen = 2
    } else if (nx === 'hafta') {
      out.recurrence = { freq: 'weekly', byWeekday: [todayWd], end: { type: 'never' } }
      recChipLabel = 'Her hafta'
      recLen = 2
    } else if (nx === 'yıl') {
      out.recurrence = { freq: 'yearly', end: { type: 'never' } }
      recChipLabel = 'Her yıl'
      recLen = 2
    } else if (WEEKDAYS[nx] !== undefined) {
      const wd = WEEKDAYS[nx]
      out.recurrence = { freq: 'weekly', byWeekday: [wd], end: { type: 'never' } }
      recChipLabel = `Her ${WEEKDAY_LABEL[wd]}`
      recLen = 2
    } else if (nx === 'ayın' && i + 2 < tokens.length) {
      const m = /^(\d{1,2})(?:['’]?(?:inci|ıncı|i|ı|u|ü)|\.)?$/.exec(low[i + 2])
      if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) {
        const day = Number(m[1])
        out.recurrence = { freq: 'monthly', byMonthDay: day, end: { type: 'never' } }
        recChipLabel = `Her ayın ${day}'i`
        recLen = 3
      }
    }
    if (out.recurrence) recIdx = i
  }
  const freq = out.recurrence?.freq
  const allowDate = !freq || freq === 'yearly'

  let explicitYear = false
  let dateChipIdx = -1
  let timeChipIdx = -1
  let recChipIdx = -1
  const reminderChips: { min: number; chip: Chip }[] = []

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    const l = low[i]
    if (i === recIdx) {
      recChipIdx = chips.length
      chips.push({ kind: 'recurrence', label: `📅 ${recChipLabel}` })
      i += recLen - 1
      continue
    }
    const setDate = (date: LocalDate, span = 1) => {
      out.date = date
      dateChipIdx = chips.length
      chips.push({ kind: 'date', label: `📅 ${formatTR(date)}` })
      i += span - 1
    }
    // tarih
    if (allowDate && out.date === undefined) {
      if (l === 'bugün') { setDate(today); continue }
      if (l === 'yarın') { setDate(addDays(today, 1)); continue }
      if (l === 'öbür' && low[i + 1] === 'gün') { setDate(addDays(today, 2), 2); continue }
      if (WEEKDAYS[l] !== undefined && !freq) {
        const diff = (WEEKDAYS[l] - todayWd + 7) % 7 || 7
        setDate(addDays(today, diff))
        continue
      }
      const dt = parseDateToken(l, today)
      if (dt && !parseTime(l)) {
        explicitYear = dt.explicitYear
        setDate(dt.date)
        continue
      }
    }
    // saat
    if (out.start === undefined) {
      const t = parseTime(l)
      if (t) {
        out.start = t.start
        out.end = t.end
        timeChipIdx = chips.length
        chips.push({ kind: 'time', label: `🕑 ${t.start}${t.end ? `–${t.end}` : ''}` })
        continue
      }
    }
    // etiket
    if (l.length > 1 && l.startsWith('#')) {
      const name = l.slice(1)
      if (!out.tags.includes(name)) {
        out.tags.push(name)
        chips.push({ kind: 'tag', label: `#${name}` })
      }
      continue
    }
    // öncelik
    if (/^![123]$/.test(l)) {
      const p = Number(l[1]) as Priority
      if (out.priority === undefined) {
        out.priority = p
        chips.push({ kind: 'priority', label: `! ${PRIORITY_LABEL[p]}` })
      }
      continue
    }
    // hatırlatma
    const rm = /^(?:h|⏰)(\d{1,4})(dk|s|g)$/.exec(l)
    if (rm && Number(rm[1]) > 0) {
      const n = Number(rm[1])
      const min = rm[2] === 'dk' ? n : rm[2] === 's' ? n * 60 : n * 1440
      if (!reminderChips.some((r) => r.min === min)) {
        const chip: Chip = { kind: 'reminder', label: `⏰ ${reminderLabel(min)}` }
        reminderChips.push({ min, chip })
        chips.push(chip)
      }
      continue
    }
    title.push(tok)
  }

  // Tarih çıkarımı (tekrar / yalnız saat).
  const passed = out.start !== undefined && minutesOf(out.start) < nowMin
  let computed = false
  const rec = out.recurrence
  if (rec) {
    if (rec.freq === 'daily') {
      out.date = passed ? addDays(today, 1) : today
      computed = true
    } else if (rec.freq === 'weekly') {
      for (let i = 0; i <= 7; i++) {
        const d = addDays(today, i)
        if (rec.byWeekday!.includes(weekdayOf(d)) && !(i === 0 && passed)) { out.date = d; break }
      }
      computed = true
    } else if (rec.freq === 'monthly') {
      const [y0, m0] = [now.getFullYear(), now.getMonth() + 1]
      for (let k = 0; k < 25; k++) {
        const idx = m0 - 1 + k
        const y = y0 + Math.floor(idx / 12)
        const m = (idx % 12) + 1
        const d = ymd(y, m, Math.min(rec.byMonthDay!, daysIn(y, m)))
        if (d < today || (d === today && passed)) continue
        out.date = d
        break
      }
      computed = true
    } else {
      // yearly
      const base = out.date ?? today
      if (out.date === undefined) computed = true
      if (base === today && passed && !explicitYear) {
        const [, bm, bd] = base.split('-').map(Number)
        const y0 = now.getFullYear()
        for (let y = y0 + 1; y <= y0 + 9; y++) {
          if (validYMD(y, bm, bd)) { out.date = ymd(y, bm, bd); break }
        }
        if (dateChipIdx >= 0) chips[dateChipIdx] = { kind: 'date', label: `📅 ${formatTR(out.date!)}` }
      } else {
        out.date = base
      }
    }
  } else if (out.date === undefined && out.start !== undefined) {
    out.date = passed ? addDays(today, 1) : today
    computed = true
  }
  if (computed && out.date !== undefined) {
    const chip: Chip = { kind: 'date', label: `📅 ${formatTR(out.date)}` }
    const at = (recChipIdx >= 0 ? recChipIdx : timeChipIdx) + 1
    chips.splice(at, 0, chip)
  }

  // Hatırlatmalar.
  if (out.date !== undefined) {
    out.reminders = reminderChips.map((r) => r.min)
  } else if (reminderChips.length > 0) {
    out.warnings.push('reminder-needs-date')
    for (const r of reminderChips) {
      r.chip.muted = true
      r.chip.label += ' (tarih gerekli)'
    }
  }

  out.title = title.join(' ')
  out.chips = chips
  return out
}

