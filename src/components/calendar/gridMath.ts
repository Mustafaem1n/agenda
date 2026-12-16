import type { LocalTime } from '../../db/types'
import { minutesOf, timeOf } from '../../lib/dates'

export const SLOT_MIN = 15
export const PX_PER_HOUR = 48
export const DEFAULT_DURATION_MIN = 60
/** Gün sonu: timeOf(1440) "24:00" verdiği için tüm bitişler 23:59'a kısılır. */
export const DAY_END_MIN = 24 * 60 - 1

export const clampMin = (min: number) => Math.max(0, Math.min(DAY_END_MIN, min))

export function yToTime(y: number): LocalTime {
  const min = Math.round(((y / PX_PER_HOUR) * 60) / SLOT_MIN) * SLOT_MIN
  return timeOf(Math.max(0, Math.min(24 * 60 - SLOT_MIN, min)))
}

/** Süreyi koruyarak aralığı güne sığdırır: başlangıç gerekirse öne çekilir, süre en az 15 dk. */
export function fitRange(startMin: number, durMin: number): { start: LocalTime; end: LocalTime } {
  const dur = Math.max(SLOT_MIN, Math.min(durMin, DAY_END_MIN))
  const s = Math.max(0, Math.min(startMin, DAY_END_MIN - dur))
  return { start: timeOf(s), end: timeOf(s + dur) }
}

export function timeToY(t: LocalTime): number {
  return (minutesOf(t) * PX_PER_HOUR) / 60
}

export function resize(start: LocalTime, end: LocalTime, deltaMin: number): { start: LocalTime; end: LocalTime } {
  const s = minutesOf(start)
  const e = Math.min(DAY_END_MIN, Math.max(s + SLOT_MIN, minutesOf(end) + deltaMin))
  return { start, end: timeOf(e) }
}

export function layoutDay(
  items: { id: string; start: LocalTime; end: LocalTime }[],
): { id: string; col: number; cols: number }[] {
  const list = items
    .map((i) => ({ id: i.id, s: minutesOf(i.start), e: Math.max(minutesOf(i.end), minutesOf(i.start) + 1) }))
    .sort((a, b) => a.s - b.s || a.e - b.e)
  const out: { id: string; col: number; cols: number }[] = []
  let cluster: { id: string; col: number }[] = []
  let clusterEnd = -1
  let colEnds: number[] = []
  const flush = () => {
    for (const c of cluster) out.push({ ...c, cols: colEnds.length })
    cluster = []
    colEnds = []
  }
  for (const it of list) {
    if (cluster.length && it.s >= clusterEnd) flush()
    let col = colEnds.findIndex((end) => end <= it.s)
    if (col === -1) col = colEnds.length
    colEnds[col] = it.e
    cluster.push({ id: it.id, col })
    clusterEnd = cluster.length === 1 ? it.e : Math.max(clusterEnd, it.e)
  }
  flush()
  return out
}
