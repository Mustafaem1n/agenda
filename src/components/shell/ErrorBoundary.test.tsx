import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

function Boom(): never {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('hata olursa Türkçe yedek seçenekleriyle fallback gösterir', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorBoundary><Boom /></ErrorBoundary>)
    expect(screen.getByText('Bir şeyler ters gitti.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verileri indir (.json)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yedekten geri yükle' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sayfayı yenile' })).toBeInTheDocument()
  })
  it('hata yoksa çocuğu gösterir', () => {
    render(<ErrorBoundary><p>tamam</p></ErrorBoundary>)
    expect(screen.getByText('tamam')).toBeInTheDocument()
  })
})
