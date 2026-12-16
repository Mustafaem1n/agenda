import { create } from 'zustand'

export type Scope = 'one' | 'following' | 'all'
type ScopeText = { label?: string; question?: string }

export const DELETE_SCOPE_TEXT = { label: 'Tekrarlı görevi sil', question: 'Bu tekrarlı görevin hangi örnekleri silinsin?' }

export function ScopeDialog({
  onChoose,
  onCancel,
  label = 'Tekrarlı görev değişikliği',
  question = 'Bu tekrarlı görevde değişiklik nereye uygulansın?',
}: { onChoose: (s: Scope) => void; onCancel: () => void; label?: string; question?: string }) {
  return (
    <div className="scope-backdrop">
      <div className="card scope-dialog" role="dialog" aria-modal="true" aria-label={label}>
        <p>{question}</p>
        <div className="scope-actions">
          <button type="button" className="btn" onClick={() => onChoose('one')}>Sadece bu</button>
          <button type="button" className="btn" onClick={() => onChoose('following')}>Bundan sonrakiler</button>
          <button type="button" className="btn btn-primary" onClick={() => onChoose('all')}>Hepsi</button>
          <button type="button" className="btn" onClick={onCancel}>Vazgeç</button>
        </div>
      </div>
    </div>
  )
}

interface ScopeAskState {
  request?: ScopeText & { resolve: (s: Scope | null) => void }
  ask: (text?: ScopeText) => Promise<Scope | null>
}

/** Bileşen dışından (kısayollar) kapsam sormak için; yanıtı ScopeHost verir. */
export const useScopeAsk = create<ScopeAskState>((set, get) => ({
  request: undefined,
  ask: (text = {}) =>
    new Promise((resolve) => {
      get().request?.resolve(null)
      set({ request: { ...text, resolve } })
    }),
}))

export function ScopeHost() {
  const request = useScopeAsk((s) => s.request)
  if (!request) return null
  const { resolve, ...text } = request
  const done = (s: Scope | null) => {
    useScopeAsk.setState({ request: undefined })
    resolve(s)
  }
  return <ScopeDialog {...text} onChoose={done} onCancel={() => done(null)} />
}
