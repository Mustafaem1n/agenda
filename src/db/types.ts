export type ID = string
export type LocalDate = string
export type LocalTime = string
export type Priority = 1 | 2 | 3
export type RecurrenceEnd =
  | { type: 'never' }
  | { type: 'until'; date: LocalDate }
  | { type: 'count'; count: number }
export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  byWeekday?: number[] // 1=Pzt..7=Paz
  byMonthDay?: number
  end: RecurrenceEnd
}
export interface Subtask {
  id: ID
  title: string
  done: boolean
}
export interface Task {
  id: ID
  title: string
  date?: LocalDate
  start?: LocalTime
  end?: LocalTime
  tagIds: ID[]
  priority?: Priority
  recurrence?: Recurrence
  reminders: number[] // dakika cinsinden "önce" ofsetleri
  subtasks: Subtask[]
  note: string
  completedAt?: number // tekrarsız görevler
  completions: LocalDate[] // tekrarlı: tamamlanan örnek tarihleri
  skipped: LocalDate[] // tekrarlı: atlanmış sayılan örnekler
  createdAt: number
  updatedAt: number
}
export interface Tag {
  id: ID
  name: string
  color: string
  updatedAt: number
}
export type NoteKind = 'free' | 'list' | 'daily'
export interface Note {
  id: ID
  title: string
  kind: NoteKind
  dailyDate?: LocalDate
  pinned: boolean
  tagIds: ID[]
  content: unknown // Tiptap JSONContent
  createdAt: number
  updatedAt: number
}
export interface Habit {
  id: ID
  name: string
  emoji: string
  target: { type: 'daily' } | { type: 'weekly'; days: number }
  doneDates: LocalDate[]
  createdAt: number
  updatedAt: number
}
export interface ReminderLog {
  key: string // `${taskId}|${occDate}|${offset}|${start ?? ''}`
  firedAt: number
  seenAt?: number
  snoozedUntil?: number
  missed?: boolean
}
export interface Meta {
  key: 'lastBackupAt' | 'notificationAsked'
  value: number | boolean
}
