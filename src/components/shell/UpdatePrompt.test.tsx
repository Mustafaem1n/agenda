import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UpdatePrompt } from './UpdatePrompt'

const sw = vi.hoisted(() => ({
  needRefresh: false,
  offlineReady: false,
  update: vi.fn(),
  setNeed: vi.fn(),
  setOffline: vi.fn(),
}))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, sw.setNeed],
    offlineReady: [sw.offlineReady, sw.setOffline],
    updateServiceWorker: sw.update,
  }),
}))

beforeEach(() => {
  sw.needRefresh = false
  sw.offlineReady = false
  vi.clearAllMocks()
})

describe('UpdatePrompt', () => {
  it('needRefresh iken "Yeni sürüm var · Yenile" gösterir, tıklayınca güncelleme çağrılır', async () => {
    sw.needRefresh = true
    render(<UpdatePrompt />)
    expect(screen.getByRole('status')).toHaveTextContent('Yeni sürüm var · Yenile')
    await userEvent.click(screen.getByRole('button', { name: 'Yenile' }))
    expect(sw.update).toHaveBeenCalledWith(true)
  })

  it('× ile kapatılır', async () => {
    sw.needRefresh = true
    render(<UpdatePrompt />)
    await userEvent.click(screen.getByRole('button', { name: 'Kapat' }))
    expect(screen.queryByText('Yeni sürüm var')).not.toBeInTheDocument()
    expect(sw.setNeed).toHaveBeenCalledWith(false)
  })

  it('offlineReady iken bildirim gösterir ve 4 sn sonra gizler', () => {
    vi.useFakeTimers()
    sw.offlineReady = true
    render(<UpdatePrompt />)
    expect(screen.getByText('Çevrimdışı kullanıma hazır')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(4000) })
    expect(sw.setOffline).toHaveBeenCalledWith(false)
    vi.useRealTimers()
  })

  it('hiçbiri yokken boş', () => {
    const { container } = render(<UpdatePrompt />)
    expect(container).toBeEmptyDOMElement()
  })
})
