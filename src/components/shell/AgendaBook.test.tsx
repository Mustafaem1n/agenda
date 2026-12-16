import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AgendaBook } from './AgendaBook'
import { useUI } from '../../state/ui'
import { toLocalDate } from '../../lib/dates'

describe('AgendaBook', () => {
  it('dört ayraç sekmesi gösterir ve tıklayınca sekme değişir', async () => {
    render(<AgendaBook left={<p>sol</p>} right={<p>sağ</p>} />)
    for (const n of ['Takvim', 'Görevler', 'Notlar', 'Özet']) {
      expect(screen.getByRole('tab', { name: n })).toBeInTheDocument()
    }
    await userEvent.click(screen.getByRole('tab', { name: 'Notlar' }))
    expect(useUI.getState().tab).toBe('notes')
    expect(screen.getByRole('tab', { name: 'Notlar' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Takvim' })).toHaveAttribute('aria-selected', 'false')
  })
})

describe('useUI.navigate', () => {
  it('ay/hafta/gün ilerletir, günü ay sonuna sıkıştırır, goToday bugüne döner', () => {
    const s = useUI.getState()
    s.setSelectedDate('2027-01-31')
    s.setCalView('month')
    s.navigate(1)
    expect(useUI.getState().selectedDate).toBe('2027-02-28')
    s.setCalView('week')
    s.navigate(-1)
    expect(useUI.getState().selectedDate).toBe('2027-02-21')
    s.setCalView('day')
    s.navigate(1)
    expect(useUI.getState().selectedDate).toBe('2027-02-22')
    s.goToday()
    expect(useUI.getState().selectedDate).toBe(toLocalDate(new Date()))
    expect(useUI.getState().calView).toBe('day')
  })
})
