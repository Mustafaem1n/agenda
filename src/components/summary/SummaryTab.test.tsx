import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { createHabit } from '../../db/repo'
import { SummaryLeft, SummaryRight } from './SummaryTab'

beforeEach(async () => { await db.habits.clear(); await db.tasks.clear() })

describe('Özet', () => {
  it('sol sayfa: 7 çubuk ve hafta gezintisi', async () => {
    render(<SummaryLeft />)
    expect(await screen.findAllByRole('img', { name: /tamamlandı$/ })).toHaveLength(7)
    const label = screen.getByText(/–/).textContent
    await userEvent.click(screen.getByRole('button', { name: 'Önceki hafta' }))
    expect(screen.getByText(/–/).textContent).not.toBe(label)
  })
  it('sağ sayfa: alışkanlık ekle, kareye tıkla, yedek yeri ve kısayol kartı', async () => {
    await createHabit({ name: 'Su', emoji: '💧' })
    render(<SummaryRight />)
    const sq = await screen.findAllByRole('button', { name: /^Su \d\d\.\d\d: yapılmadı$/ })
    expect(sq).toHaveLength(14)
    await userEvent.click(sq[13])
    expect(await screen.findByRole('button', { name: /^Su \d\d\.\d\d: yapıldı$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Yedek' })).toHaveTextContent('Yedekleme yakında')
    expect(screen.getByRole('heading', { name: 'Kısayollar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '+ Yeni alışkanlık' }))
    await userEvent.type(screen.getByLabelText('Ad'), 'Oku')
    await userEvent.click(screen.getByRole('button', { name: 'Ekle' }))
    expect(await screen.findByText(/Oku/)).toBeInTheDocument()
  })
})
