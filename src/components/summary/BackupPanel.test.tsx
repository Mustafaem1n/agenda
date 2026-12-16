import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, SCHEMA_VERSION } from '../../db/db'
import { getMeta } from '../../db/repo'
import * as download from '../../lib/download'
import { BackupBanner } from '../shell/BackupBanner'
import { BackupPanel } from './BackupPanel'

const task = (id: string) => ({ id, title: id, tagIds: [], reminders: [], subtasks: [], note: '', completions: [], skipped: [], createdAt: 1, updatedAt: 1 })
const backupText = (ids: string[]) => JSON.stringify({ app: 'ajanda', schemaVersion: SCHEMA_VERSION, exportedAt: 1, tasks: ids.map(task), tags: [], notes: [], habits: [] })
const pick = (text: string) => userEvent.upload(screen.getByLabelText('Yedek dosyası seç'), new File([text], 'y.json', { type: 'application/json' }))

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.tags.clear(), db.notes.clear(), db.habits.clear(), db.meta.clear()])
  vi.restoreAllMocks()
})

describe('BackupPanel', () => {
  it('geçersiz dosya Türkçe hata gösterir ve db değişmez', async () => {
    await db.tasks.add(task('keep'))
    render(<BackupPanel />)
    await pick('{"foo":1}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Ajanda yedeği değil')
    expect((await db.tasks.toArray()).map((t) => t.id)).toEqual(['keep'])
  })

  it('üzerine yaz: önce mevcut veri -onceki dosyasıyla iner, sonra içe aktarılır', async () => {
    const dl = vi.spyOn(download, 'downloadBlob').mockImplementation(() => {})
    await db.tasks.add(task('old'))
    render(<BackupPanel />)
    await pick(backupText(['a', 'b']))
    expect(await screen.findByText(/2 görev, 0 not, 0 alışkanlık/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Üzerine yaz' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('yedeği indiriliyor')
    await userEvent.click(screen.getByRole('button', { name: /Yedeği indir ve üzerine yaz/ }))
    await waitFor(async () => expect((await db.tasks.toArray()).map((t) => t.id).sort()).toEqual(['a', 'b']))
    expect(dl).toHaveBeenCalledTimes(1)
    expect(dl.mock.calls[0][0]).toMatch(/^ajanda-yedek-\d{4}-\d\d-\d\d-onceki\.json$/)
  })

  it('önceki indirme başarısız olursa db değişmez ve lastBackupAt yazılmaz', async () => {
    vi.spyOn(download, 'downloadBlob').mockImplementation(() => { throw new Error('indirme') })
    await db.tasks.add(task('old'))
    render(<BackupPanel />)
    await pick(backupText(['a']))
    await userEvent.click(await screen.findByRole('button', { name: 'Üzerine yaz' }))
    await userEvent.click(screen.getByRole('button', { name: /Yedeği indir ve üzerine yaz/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('veriler değişmedi')
    expect((await db.tasks.toArray()).map((t) => t.id)).toEqual(['old'])
    expect(await getMeta('lastBackupAt')).toBeUndefined()
  })

  it('birleştir mevcut kayıtları korur', async () => {
    await db.tasks.add(task('old'))
    render(<BackupPanel />)
    await pick(backupText(['a']))
    await userEvent.click(await screen.findByRole('button', { name: 'Birleştir' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(2))
  })
})

describe('BackupBanner', () => {
  it('veri yoksa görünmez', async () => {
    render(<BackupBanner />)
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('status')).toBeNull()
  })
  it('kayıt var, yedek yok: HENÜZ YEDEK YOK; × ile gizlenir', async () => {
    await db.tasks.add(task('a'))
    render(<BackupBanner />)
    expect(await screen.findByText('HENÜZ YEDEK YOK')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Kapat' }))
    expect(screen.queryByText('HENÜZ YEDEK YOK')).toBeNull()
  })
  it('Şimdi indir başarısız olursa Türkçe hata gösterir', async () => {
    vi.spyOn(download, 'downloadBlob').mockImplementation(() => { throw new Error('x') })
    await db.tasks.add(task('a'))
    render(<BackupBanner />)
    await userEvent.click(await screen.findByRole('button', { name: 'Şimdi indir' }))
    expect(await screen.findByText('Yedek indirilemedi.')).toBeInTheDocument()
  })
  it('9 gün önce yedek: SON YEDEK: 9 GÜN ÖNCE; 2 gün önce: görünmez', async () => {
    await db.tasks.add(task('a'))
    await db.meta.put({ key: 'lastBackupAt', value: Date.now() - 9 * 86400000 - 1000 })
    const { unmount } = render(<BackupBanner />)
    expect(await screen.findByText('SON YEDEK: 9 GÜN ÖNCE')).toBeInTheDocument()
    unmount()
    await db.meta.put({ key: 'lastBackupAt', value: Date.now() - 2 * 86400000 })
    render(<BackupBanner />)
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
