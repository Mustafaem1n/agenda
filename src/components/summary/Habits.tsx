import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { createHabit, toggleHabitDate } from '../../db/repo'
import type { Habit } from '../../db/types'
import { last14, streak } from '../../lib/habits'
import { useUndo } from '../tasks/UndoToast'
import type { LocalDate } from '../../db/types'

const dm = (d: LocalDate) => {
  const [, m, day] = d.split('-')
  return `${day}.${m}`
}

function NewHabitForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('✓')
  const [weekly, setWeekly] = useState(false)
  const [days, setDays] = useState(3)
  return (
    <form
      className="habit-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        await createHabit({
          name: name.trim(),
          emoji: emoji.trim() || '✓',
          target: weekly ? { type: 'weekly', days: Math.min(7, Math.max(1, days || 1)) } : { type: 'daily' },
        })
        onDone()
      }}
    >
      <label>Ad <input className="dashed-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Emoji <input className="dashed-input habit-emoji-input" value={emoji} maxLength={4} onChange={(e) => setEmoji(e.target.value)} /></label>
      <label>
        Hedef{' '}
        <select className="dashed-input" value={weekly ? 'weekly' : 'daily'} onChange={(e) => setWeekly(e.target.value === 'weekly')}>
          <option value="daily">Her gün</option>
          <option value="weekly">Haftada X gün</option>
        </select>
      </label>
      {weekly && (
        <label>
          Gün sayısı <input className="dashed-input habit-days-input" type="number" min={1} max={7} value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </label>
      )}
      <button type="submit" className="btn btn-primary">Ekle</button>
      <button type="button" className="btn" onClick={onDone}>Vazgeç</button>
    </form>
  )
}

function HabitRow({ habit, today }: { habit: Habit; today: LocalDate }) {
  const push = useUndo((s) => s.push)
  return (
    <li className="habit-row">
      <span className="habit-name">{habit.emoji} {habit.name}</span>
      <span className="habit-squares">
        {last14(habit, today).map(({ date, done }) => (
          <button
            key={date}
            type="button"
            className={`habit-sq${done ? ' on' : ''}`}
            aria-pressed={done}
            aria-label={`${habit.name} ${dm(date)}: ${done ? 'yapıldı' : 'yapılmadı'}`}
            onClick={() => toggleHabitDate(habit.id, date)}
          />
        ))}
      </span>
      <span className="habit-streak">🔥 {streak(habit, today)}</span>
      <button
        type="button"
        className="btn habit-del"
        aria-label={`${habit.name} alışkanlığını sil`}
        onClick={async () => {
          await db.habits.delete(habit.id)
          push('Alışkanlık silindi', async () => { await db.habits.put(habit) })
        }}
      >
        Sil
      </button>
    </li>
  )
}

export function Habits({ today }: { today: LocalDate }) {
  const habits = useLiveQuery(() => db.habits.toArray().then((h) => h.sort((a, b) => a.createdAt - b.createdAt)), [])
  const [adding, setAdding] = useState(false)
  return (
    <section aria-labelledby="habits-title" className="habits">
      <div className="cal-head">
        <h2 id="habits-title">Alışkanlıklar</h2>
        {!adding && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>+ Yeni alışkanlık</button>}
      </div>
      {adding && <NewHabitForm onDone={() => setAdding(false)} />}
      {habits && habits.length === 0 && !adding && <p>Henüz alışkanlık yok.</p>}
      <ul className="habit-list">
        {habits?.map((h) => <HabitRow key={h.id} habit={h} today={today} />)}
      </ul>
    </section>
  )
}
