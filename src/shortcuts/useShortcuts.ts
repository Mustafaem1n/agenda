import { useEffect } from 'react'
import { useUI } from '../state/ui'
import { shortcuts } from './registry'

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || !!el.closest?.('[contenteditable="true"]')
}

export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const overlay = useUI.getState().overlay
      // Uygulama içi onay/kapsam diyaloğu açıkken kısayollar susar (overlay'ler kendi kuralına tabi)
      if (!overlay && document.querySelector('[role="dialog"][aria-modal="true"]')) return
      const typing = isTyping(e.target)
      for (const s of shortcuts) {
        if (!s.match(e)) continue
        const declaresMod = s.keys.includes('Ctrl/⌘')
        if (!declaresMod && (e.ctrlKey || e.metaKey || e.altKey)) continue
        if (typing && !s.allowInInput) continue
        if (overlay && s.id !== 'escape' && s.id !== 'palette') continue
        if (declaresMod) e.preventDefault()
        s.run(e)
        return
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}
