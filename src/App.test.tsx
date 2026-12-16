import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('Ajanda başlığını gösterir', () => {
    render(<App />)
    expect(screen.getByText(/ajanda/i)).toBeInTheDocument()
  })
})
