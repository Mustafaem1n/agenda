import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('Ajanda başlığını ve sekmeleri gösterir', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: /ajanda/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Takvim' })).toBeInTheDocument()
  })
})
