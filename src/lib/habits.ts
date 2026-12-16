import type { Habit, LocalDate } from '../db/types'
import { addDays, weekStart } from './dates'

export function streak(habit: Habit, today: LocalDate): number {
  const done = new Set(habit.doneDates)
  const t = habit.target
  if (t.type === 'daily') {
    let d = done.has(today) ? today : addDays(today, -1)
    let n = 0
    while (done.has(d)) {
      n++
      d = addDays(d, -1)
    }
    return n
  }
  const count = (ws: LocalDate) => Array.from({ length: 7 }, (_, i) => addDays(ws, i)).filter((d) => done.has(d)).length
  const need = Math.max(1, t.days)
  const cur = weekStart(today)
  let n = count(cur) >= need ? 1 : 0
  for (let ws = addDays(cur, -7); count(ws) >= need; ws = addDays(ws, -7)) n++
  return n
}

export function last14(habit: Habit, today: LocalDate): { date: LocalDate; done: boolean }[] {
  return Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13)
    return { date, done: habit.doneDates.includes(date) }
  })
}
