import { useEffect } from 'react'
import { create } from 'zustand'

interface UndoState {
  current?: { label: string; undo?: () => Promise<void>; nonce: number }
  /** `undo` verilmezse yalnızca bilgi bildirimi gösterilir. */
  push: (label: string, undo?: () => Promise<void>) => void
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
  const undo = current.undo
  return (
    <div className="undo-toast" role="status">
      <span>{current.label}</span>
      {undo && (
        <>
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              clear()
              try {
                await undo()
              } catch {
                push('Geri alınamadı')
              }
            }}
          >
            Geri al
          </button>
        </>
      )}
    </div>
  )
}
