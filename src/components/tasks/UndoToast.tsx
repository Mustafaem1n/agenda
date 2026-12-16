import { useEffect } from 'react'
import { create } from 'zustand'

interface UndoState {
  current?: { label: string; undo: () => Promise<void>; nonce: number }
  push: (label: string, undo: () => Promise<void>) => void
  clear: () => void
}

let nonce = 0
export const useUndo = create<UndoState>((set) => ({
  current: undefined,
  push: (label, undo) => set({ current: { label, undo, nonce: ++nonce } }),
  clear: () => set({ current: undefined }),
}))

export function UndoToast() {
  const current = useUndo((s) => s.current)
  const clear = useUndo((s) => s.clear)
  const push = useUndo((s) => s.push)
  useEffect(() => {
    if (!current) return
    const t = setTimeout(clear, 5000)
    return () => clearTimeout(t)
  }, [current, clear])
  if (!current) return null
  return (
    <div className="undo-toast" role="status">
      <span>{current.label}</span>
      <span aria-hidden="true"> · </span>
      <button
        type="button"
        className="btn"
        onClick={async () => {
          const u = current.undo
          clear()
          try {
            await u()
          } catch {
            push('Geri alınamadı', async () => {})
          }
        }}
      >
        Geri al
      </button>
    </div>
  )
}
