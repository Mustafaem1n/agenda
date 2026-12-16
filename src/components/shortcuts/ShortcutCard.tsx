import { useEffect, useRef } from 'react'
import { quickAddSyntax, shortcuts } from '../../shortcuts/registry'
import { useUI } from '../../state/ui'

function Content() {
  return (
    <>
      <h2 id="shortcut-card-title">Kısayollar</h2>
      <table className="shortcut-table">
        <tbody>
          {shortcuts.map((s) => (
            <tr key={s.id}>
              <th scope="row">{s.keys.map((k) => <kbd key={k}>{k}</kbd>)}</th>
              <td>{s.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Hızlı ekleme dili</h3>
      <table className="shortcut-table">
        <tbody>
          {quickAddSyntax.map((q) => (
            <tr key={q.example}>
              <th scope="row"><code>{q.example}</code></th>
              <td>{q.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function ShortcutCard({ inline = false }: { inline?: boolean }) {
  const setOverlay = useUI((s) => s.setOverlay)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (inline) return
    const prev = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => prev?.focus?.()
  }, [inline])
  if (inline) {
    return <section className="shortcut-card card" aria-labelledby="shortcut-card-title"><Content /></section>
  }
  return (
    <div className="overlay-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOverlay(undefined) }}>
      <div className="overlay-dialog paper" role="dialog" aria-modal="true" aria-labelledby="shortcut-card-title">
        <button ref={closeRef} type="button" className="btn overlay-close" aria-label="Kapat" onClick={() => setOverlay(undefined)}>×</button>
        <Content />
      </div>
    </div>
  )
}
