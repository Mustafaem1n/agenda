import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()
  const [dismissedUpdate, setDismissedUpdate] = useState(false)

  useEffect(() => {
    if (needRefresh) setDismissedUpdate(false)
  }, [needRefresh])

  useEffect(() => {
    if (!offlineReady) return
    const t = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(t)
  }, [offlineReady, setOfflineReady])

  if (needRefresh && !dismissedUpdate) {
    return (
      <div className="pwa-toast" role="status">
        <span>Yeni sürüm var</span>
        <span aria-hidden="true"> · </span>
        <button type="button" className="btn" onClick={() => void updateServiceWorker(true)}>Yenile</button>
        <button
          type="button"
          className="pwa-toast-close"
          aria-label="Kapat"
          onClick={() => {
            setDismissedUpdate(true)
            setNeedRefresh(false)
          }}
        >
          ×
        </button>
      </div>
    )
  }
  if (offlineReady) {
    return <div className="pwa-toast" role="status">Çevrimdışı kullanıma hazır</div>
  }
  return null
}
