import { Component, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { importBackup, validateBackup } from '../../lib/backup'
import { downloadBackup } from '../../lib/backupActions'

const readText = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsText(f)
  })

function Fallback() {
  const input = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string>()
  const download = () => downloadBackup().catch(() => setMsg('Veriler indirilemedi.'))
  const restore = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = validateBackup(await readText(f))
      if (!r.ok) return setMsg('Geçerli bir Ajanda yedeği değil; hiçbir şey değiştirilmedi.')
      await downloadBackup('-onceki')
      await importBackup(r.file, 'overwrite')
      location.reload()
    } catch {
      setMsg('Geri yükleme başarısız oldu; veriler değişmedi.')
    }
  }
  return (
    <div className="card" role="alert" style={{ margin: 24, padding: 16 }}>
      <h2>Bir şeyler ters gitti.</h2>
      <p>Verilerin cihazında duruyor. Önce yedeğini indirmeni öneririz.</p>
      <div className="backup-actions">
        <button type="button" className="btn btn-primary" onClick={() => void download()}>Verileri indir (.json)</button>
        <button type="button" className="btn" onClick={() => input.current?.click()}>Yedekten geri yükle</button>
        <button type="button" className="btn" onClick={() => location.reload()}>Sayfayı yenile</button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Yedek dosyası seç" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = '' }} />
      {msg && <p className="backup-error">{msg}</p>}
    </div>
  )
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children
  }
}
