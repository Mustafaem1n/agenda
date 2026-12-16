import Dexie, { type EntityTable } from 'dexie'
import type { Habit, Meta, Note, ReminderLog, Tag, Task } from './types'

export const SCHEMA_VERSION = 1

export const db = new Dexie('ajanda') as Dexie & {
  tasks: EntityTable<Task, 'id'>
  tags: EntityTable<Tag, 'id'>
  notes: EntityTable<Note, 'id'>
  habits: EntityTable<Habit, 'id'>
  reminderLog: EntityTable<ReminderLog, 'key'>
  meta: EntityTable<Meta, 'key'>
}

db.version(SCHEMA_VERSION).stores({
  tasks: 'id, date, updatedAt',
  tags: 'id, &name',
  notes: 'id, kind, dailyDate, pinned, updatedAt',
  habits: 'id',
  reminderLog: 'key',
  meta: 'key',
})
