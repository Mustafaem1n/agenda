import { db } from '../db/db'
import { useUI } from '../state/ui'
import { exportAll, markBackedUp } from './backup'
import { downloadBlob } from './download'
import { calendarToIcs, notesZip } from './ics'
import { linkResolver } from './markdown'

export const IMPORT_INPUT_ATTR = 'data-backup-input'

/** İndirme başarılı olduktan sonra lastBackupAt yazılır. */
export async function downloadBackup(suffix = ''): Promise<void> {
  const now = new Date()
  const { fileName, data } = await exportAll(now, { stamp: false })
  downloadBlob(suffix ? fileName.replace(/\.json$/, `${suffix}.json`) : fileName, new Blob([JSON.stringify(data)], { type: 'application/json' }))
  await markBackedUp(now)
}

export async function downloadCalendar(): Promise<void> {
  const [tasks, tags] = await Promise.all([db.tasks.toArray(), db.tags.toArray()])
  downloadBlob('ajanda-takvim.ics', new Blob([calendarToIcs(tasks, tags, new Date())], { type: 'text/calendar' }))
}

export async function downloadNotes(): Promise<void> {
  const [notes, tasks] = await Promise.all([db.notes.toArray(), db.tasks.toArray()])
  const blob = await notesZip(notes, linkResolver(notes, tasks))
  downloadBlob('ajanda-notlar.zip', blob)
}

/** Komut paleti: Özet sekmesine geçip gizli dosya seçiciyi açar. */
export function openImportPicker(): void {
  useUI.getState().setTab('summary')
  const click = (tries: number) => {
    const el = document.querySelector<HTMLInputElement>(`[${IMPORT_INPUT_ATTR}]`)
    if (el) el.click()
    else if (tries > 0) setTimeout(() => click(tries - 1), 30)
  }
  setTimeout(() => click(10), 0)
}
