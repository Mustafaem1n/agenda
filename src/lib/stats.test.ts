import { describe, expect, it } from 'vitest'
import type { Note, Tag, Task } from '../db/types'
import { weeklyStats } from './stats'

const today = '2026-12-16'
const week = '2026-12-14' // Pzt
const ms = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const task = (p: Partial<Task>): Task => ({
  id: Math.random().toString(), title: 't', tagIds: [], reminders: [], subtasks: [], note: '',
  completions: [], skipped: [], createdAt: 0, updatedAt: 0, ...p,
})
const note = (p: Partial<Note>): Note => ({
  id: Math.random().toString(), title: 'n', kind: 'free', pinned: false, tagIds: [], content: null,
  createdAt: ms(2026, 12, 15), updatedAt: 0, ...p,
})
const tags: Tag[] = [
  { id: 'a', name: 'iş', color: '#111', updatedAt: 0 },
  { id: 'b', name: 'ev', color: '#222', updatedAt: 0 },
  { id: 'c', name: 'boş', color: '#333', updatedAt: 0 },
]

describe('weeklyStats', () => {
  it('perDay Pazartesi=0, önceki haftayla kıyas, recurring completions', () => {
    const tasks = [
      task({ completedAt: ms(2026, 12, 14), tagIds: ['a'] }),
      task({ completedAt: ms(2026, 12, 14, 23), tagIds: ['a', 'b'] }),
      task({ completedAt: ms(2026, 12, 20), tagIds: ['b'] }),
      task({ completedAt: ms(2026, 12, 21) }), // gelecek hafta
      task({ completedAt: ms(2026, 12, 10) }), // geçen hafta
      task({ date: '2026-12-01', recurrence: { freq: 'daily', end: { type: 'never' } }, completions: ['2026-12-15', '2026-12-08'] }),
    ]
    const s = weeklyStats(tasks, [], tags, week, today)
    expect(s.perDay).toEqual([2, 1, 0, 0, 0, 0, 1])
    expect(s.completed).toBe(4)
    expect(s.prevCompleted).toBe(2)
    expect(s.byTag).toEqual([
      { name: 'iş', color: '#111', count: 2 },
      { name: 'ev', color: '#222', count: 2 },
    ])
  })
  it('tekrarlı görev 3 kez kaçırıldıysa overdue 1', () => {
    const t = task({ title: 'su', date: '2026-12-13', recurrence: { freq: 'daily', end: { type: 'never' } } })
    expect(weeklyStats([t], [], tags, week, today).overdue).toEqual([{ title: 'su' }])
  })
  it('notesWritten boş günlük notu saymaz', () => {
    const full = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }
    const notes = [
      note({}),
      note({ kind: 'daily', content: null }),
      note({ kind: 'daily', content: full }),
      note({ createdAt: ms(2026, 12, 1) }),
    ]
    expect(weeklyStats([], notes, tags, week, today).notesWritten).toBe(2)
  })
})
