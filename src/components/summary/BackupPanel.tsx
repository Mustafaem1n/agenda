import { useRef, useState } from 'react'
import { importBackup, validateBackup, type BackupFile, type ValidateResult } from '../../lib/backup'
import { toLocalDate, formatTR } from '../../lib/dates'
import { IMPORT_INPUT_ATTR, downloadBackup, downloadCalendar, downloadNotes } from '../../lib/backupActions'
import { backupStampText, useBackupStatus } from '../shell/BackupBanner'
import { Stamp } from '../shell/Stamp'

export const ERRORS: Record<Extract<ValidateResult, { ok: false }>['error'], string> = {
  'not-json': 'Dosya geçerli bir JSON değil.',
  'not-ajanda': 'Bu dosya bir Ajanda yedeği değil.',
  'newer-version': 'Bu yedek Ajanda’nın daha yeni bir sürümünden; önce uygulamayı güncelle.',
  'invalid-shape': 'Yedek dosyası bozuk ya da eksik; içe aktarılmadı.',
}

const readText = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsText(f)
  })

type Pending = { file: BackupFile; summary: { tasks: number; notes: number; habits: number } }

export function BackupPanel() {
  const status = useBackupStatus()
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Pending>()
  const [confirming, setConfirming] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean }>()
  const [busy, setBusy] = useState(false)

  const pick = async (f: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!f) return
    setMessage(undefined)
    setPending(undefined)
    let text: string
    try {
      text = await readText(f)
    } catch {
      setMessage({ text: 'Dosya okunamadı.', error: true })
      return
    }
    const r = validateBackup(text)
    if (!r.ok) setMessage({ text: ERRORS[r.error], error: true })
    else setPending({ file: r.file, summary: r.summary })
  }

  const run = async (mode: 'merge' | 'overwrite') => {
    if (!pending) return
    setBusy(true)
    try {
      if (mode === 'overwrite') await downloadBackup('-onceki')
      await importBackup(pending.file, mode)
      setMessage({ text: mode === 'merge' ? 'Yedek mevcut verilerle birleştirildi.' : 'Yedek içe aktarıldı; mevcut veriler değiştirildi.', error: false })
    } catch {
      setMessage({ text: 'İçe aktarma başarısız oldu; veriler değişmedi.', error: true })
    } finally {
      setPending(undefined)
      setConfirming(false)
      setBusy(false)
    }
  }

  const act = (fn: () => Promise<void>) => () =>
    void fn().catch(() => setMessage({ text: 'İşlem başarısız oldu.', error: true }))

  return (
    <section aria-label="Yedek" className="backup-slot">
      <h2>Yedek</h2>
      <div className="card backup-box">
        {status.due ? (
          <Stamp>{backupStampText(status.days)}</Stamp>
        ) : status.last !== undefined ? (
          <p className="backup-last">Son yedek: {formatTR(toLocalDate(new Date(status.last)))}</p>
        ) : null}
        <div className="backup-actions">
          <button type="button" className="btn btn-primary" onClick={act(() => downloadBackup())}>⤓ Tümünü indir (.json)</button>
          <button type="button" className="btn" onClick={() => input.current?.click()}>⤒ İçe aktar</button>
          <button type="button" className="btn" onClick={act(downloadCalendar)}>📆 Takvimi indir (.ics)</button>
          <button type="button" className="btn" onClick={act(downloadNotes)}>⤓ Notları indir (.zip)</button>
        </div>
        <input
          ref={input}
          {...{ [IMPORT_INPUT_ATTR]: '' }}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Yedek dosyası seç"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'backup-error' : 'backup-ok'}>{message.text}</p>}
        {pending && !confirming && (
          <div className="backup-import">
            <p>
              Dosyada {pending.summary.tasks} görev, {pending.summary.notes} not, {pending.summary.habits} alışkanlık var.
            </p>
            <div className="backup-actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run('merge')}>Birleştir</button>
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(true)}>Üzerine yaz</button>
              <button type="button" className="btn" disabled={busy} onClick={() => setPending(undefined)}>Vazgeç</button>
            </div>
          </div>
        )}
        {pending && confirming && (
          <div className="scope-backdrop">
            <div className="card scope-dialog" role="dialog" aria-modal="true" aria-label="Üzerine yazmayı onayla">
              <p>Mevcut tüm verilerin yerine yedekteki veriler konacak. Önce mevcut verilerin yedeği indiriliyor.</p>
              <div className="scope-actions">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run('overwrite')}>Yedeği indir ve üzerine yaz</button>
                <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>Vazgeç</button>
              </div>
            </div>
          </div>
        )}
        <p className="backup-hint">İçe aktarırken sorar: birleştir mi, üzerine yaz mı? · 7 günde bir yedek hatırlatması</p>
      </div>
    </section>
  )
}
