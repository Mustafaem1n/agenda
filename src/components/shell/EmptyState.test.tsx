import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/db'
import { createTask } from '../../db/repo'
import { EmptyState } from './EmptyState'

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.notes.clear(), db.tags.clear()])
})

describe('EmptyState', () => {
  it('örnek görevler ekle: 3 görev + 1 sabit not oluşturur', async () => {
    render(<EmptyState />)
    await userEvent.click(await screen.findByRole('button', { name: 'Örnek görevler ekle' }))
    await waitFor(async () => {
      expect(await db.tasks.count()).toBe(3)
      expect(await db.notes.count()).toBe(1)
    })
    const tasks = await db.tasks.toArray()
    expect(tasks.map((t) => t.title).sort()).toEqual(['Dişçi', 'Kahvaltı', 'Spor'])
    expect(tasks.find((t) => t.title === 'Dişçi')?.reminders).toEqual([30])
    expect(tasks.find((t) => t.title === 'Spor')?.recurrence?.freq).toBe('weekly')
    const [note] = await db.notes.toArray()
    expect(note).toMatchObject({ title: 'Hoş geldin', pinned: true })
    expect(JSON.stringify(note.content).match(/taskItem/g)).toHaveLength(2)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Örnek görevler ekle' })).not.toBeInTheDocument())
  })

  it('çift tıklama: yalnızca 3 görev ve 1 not', async () => {
    render(<EmptyState />)
    const btn = await screen.findByRole('button', { name: 'Örnek görevler ekle' })
    await userEvent.dblClick(btn)
    await waitFor(async () => expect(await db.tasks.count()).toBe(3))
    await new Promise((r) => setTimeout(r, 50))
    expect(await db.tasks.count()).toBe(3)
    expect(await db.notes.count()).toBe(1)
  })

  it('veri varsa görünmez', async () => {
    await createTask({ title: 'x' })
    const { container } = render(<EmptyState />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
