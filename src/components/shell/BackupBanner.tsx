import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { daysSinceBackup } from '../../lib/backup'
import { downloadBackup } from '../../lib/backupActions'
import { Stamp } from './Stamp'

export const BACKUP_DUE_DAYS = 7

/** Yedek durumu: kayıt var ve (hiç yedek yok ya da ≥7 gün geçti) ise `due`. */
export function useBackupStatus(): { loading: boolean; due: boolean; days?: number; last?: number } {
  const state = useLiveQuery(async () => {
    const [t, n, h, meta] = await Promise.all([db.tasks.count(), db.notes.count(), db.habits.count(), db.meta.get('lastBackupAt')])
    return { hasData: t + n + h > 0, last: typeof meta?.value === 'number' ? meta.value : undefined }
  }, [])
  if (!state) return { loading: true, due: false }
  const days = daysSinceBackup(state.last, new Date())
  const due = state.hasData && (days === undefined || days >= BACKUP_DUE_DAYS)
  return { loading: false, due, days, last: state.last }
}

export function backupStampText(days: number | undefined): string {
  return days === undefined ? 'HENÜZ YEDEK YOK' : `SON YEDEK: ${days} GÜN ÖNCE`
}

export function BackupBanner() {
  const { due, days } = useBackupStatus()
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState(false)
  if (!due || hidden) return null
  return (
    <div className="backup-banner" role="status">
      <Stamp>{backupStampText(days)}</Stamp>
      <button type="button" className="btn btn-primary" onClick={() => { setError(false); downloadBackup().catch(() => setError(true)) }}>Şimdi indir</button>
      {error && <span role="alert" className="backup-error">Yedek indirilemedi.</span>}
      <button type="button" className="btn" aria-label="Kapat" onClick={() => setHidden(true)}>×</button>
    </div>
  )
}
