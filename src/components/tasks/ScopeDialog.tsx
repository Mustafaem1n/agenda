export type Scope = 'one' | 'following' | 'all'

export function ScopeDialog({ onChoose, onCancel }: { onChoose: (s: Scope) => void; onCancel: () => void }) {
  return (
    <div className="scope-backdrop">
      <div className="card scope-dialog" role="dialog" aria-modal="true" aria-label="Tekrarlı görev değişikliği">
        <p>Bu tekrarlı görevde değişiklik nereye uygulansın?</p>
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
