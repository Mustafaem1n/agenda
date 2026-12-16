import { describe, expect, it } from 'vitest'
import { parseQuickAdd } from './quickAdd'

const now = new Date(2026, 11, 16, 10, 0) // Çarşamba
const p = (s: string, n = now) => parseQuickAdd(s, n)
const kinds = (s: string) => p(s).chips.map((c) => c.kind)

describe('parseQuickAdd', () => {
  it('yarın + saat + etiket', () => {
    const r = p('yarın 14:00 dişçi #sağlık')
    expect(r).toMatchObject({ date: '2026-12-17', start: '14:00', tags: ['sağlık'], title: 'dişçi', kind: 'task' })
    expect(kinds('yarın 14:00 dişçi #sağlık')).toEqual(['date', 'time', 'tag'])
  })
  it('göreli tarihler ve gün adları', () => {
    expect(p('öbür gün kira').date).toBe('2026-12-18')
    expect(p('öbür gün kira').title).toBe('kira')
    expect(p('cuma rapor').date).toBe('2026-12-18')
    expect(p('salı spor').date).toBe('2026-12-22')
    expect(p('çarşamba x').date).toBe('2026-12-23')
    expect(p('pzt x').date).toBe('2026-12-21')
    expect(p('bugün x').date).toBe('2026-12-16')
  })
  it('sayısal tarihler', () => {
    expect(p('20.12 doğum günü').date).toBe('2026-12-20')
    expect(p('20.01 vize').date).toBe('2027-01-20')
    expect(p('20.12.2027 x').date).toBe('2027-12-20')
    expect(p('9.12 x').date).toBe('2027-12-09')
    expect(p('16.12 x').date).toBe('2026-12-16')
    expect(p('31.02 x').title).toBe('31.02 x')
  })
  it('9.30 saattir; geçtiği için yarın', () => {
    const r = p('9.30 x')
    expect(r.start).toBe('09:30')
    expect(r.date).toBe('2026-12-17')
    expect(r.title).toBe('x')
  })
  it('saat aralığı', () => {
    const r = p('14:00-15:30 toplantı')
    expect(r).toMatchObject({ start: '14:00', end: '15:30', date: '2026-12-16', title: 'toplantı' })
    expect(p('15:00-14:00 x').title).toBe('15:00-14:00 x')
    expect(p('25:00 x').title).toBe('25:00 x')
    expect(p('25:99 x').start).toBeUndefined()
    expect(p('23:60 x').start).toBeUndefined()
    expect(p('09:00-24:00 x').end).toBeUndefined()
  })
  it('tarihsiz saat: geçtiyse yarın', () => {
    expect(p('09:00 kahvaltı').date).toBe('2026-12-17')
    expect(p('14:00 dişçi', new Date(2026, 11, 16, 23, 50)).date).toBe('2026-12-17')
    expect(p('14:00 dişçi').date).toBe('2026-12-16')
    expect(kinds('09:00 kahvaltı')).toEqual(['time', 'date'])
  })
  it('haftalık tekrar', () => {
    const r = p('her salı 19:30 spor #sağlık !1 h30dk')
    expect(r.recurrence).toEqual({ freq: 'weekly', byWeekday: [2], end: { type: 'never' } })
    expect(r.date).toBe('2026-12-22')
    expect(r.title).toBe('spor')
    const r2 = p('her çarşamba 19:30 x')
    expect(r2).toMatchObject({ date: '2026-12-16', start: '19:30' })
    expect(r.priority).toBe(1)
    expect(r.reminders).toEqual([30])
    expect(p('her çarşamba 09:30 x').date).toBe('2026-12-23')
    expect(p('her hafta x').recurrence?.byWeekday).toEqual([3])
  })
  it('günlük, aylık, yıllık', () => {
    const d = p('her gün su iç')
    expect(d.recurrence).toEqual({ freq: 'daily', end: { type: 'never' } })
    expect(d.date).toBe('2026-12-16')
    expect(d.title).toBe('su iç')
    expect(p('her gün 08:00 x').date).toBe('2026-12-17')
    for (const s of ["her ayın 1'i kira", 'her ayın 1’i kira', 'her ayın 1i kira', 'her ayın 1. kira']) {
      const m = p(s)
      expect(m.recurrence).toEqual({ freq: 'monthly', byMonthDay: 1, end: { type: 'never' } })
      expect(m.date).toBe('2027-01-01')
      expect(m.title).toBe('kira')
    }
    expect(p("her ayın 16'sı x").title).toBe("her ayın 16'sı x")
    expect(p("her ayın 16'i x").date).toBe('2026-12-16')
    const y = p('her yıl 29.10 bayrak')
    expect(y.recurrence?.freq).toBe('yearly')
    expect(y.date).toBe('2027-10-29')
    expect(y.title).toBe('bayrak')
    expect(kinds('her yıl 29.10 bayrak')).toEqual(['recurrence', 'date'])
  })
  it('hatırlatmalar', () => {
    expect(p('h10dk h1s h1g ⏰2s yarın x').reminders).toEqual([10, 60, 1440, 120])
    expect(p('h60dk h1s yarın x').reminders).toEqual([60])
  })
  it('tarihsiz hatırlatma uyarı verir', () => {
    const r = p('h10dk x')
    expect(r.reminders).toEqual([])
    expect(r.warnings).toEqual(['reminder-needs-date'])
    expect(r.chips).toHaveLength(1)
    expect(r.chips[0]).toMatchObject({ kind: 'reminder', muted: true })
    expect(r.title).toBe('x')
  })
  it('not', () => {
    expect(p('N market listesi')).toMatchObject({ kind: 'note', title: 'market listesi' })
    expect(kinds('N market listesi')).toEqual(['note'])
    expect(p('Nane al')).toMatchObject({ kind: 'task', title: 'Nane al' })
  })
  it('Türkçe küçük harf, başlık orijinal', () => {
    const r = p('#İş Toplantı  Ali')
    expect(r.tags).toEqual(['iş'])
    expect(r.title).toBe('Toplantı Ali')
  })
  it('tanınmayanlar başlıkta kalır', () => {
    expect(p('kitap 3.bölüm').title).toBe('kitap 3.bölüm')
    expect(p('!5 x !2').title).toBe('!5 x')
    expect(p('!5 x !2').priority).toBe(2)
  })
  it('çip sırası girişteki sıradır', () => {
    expect(kinds('#a !2 h5dk yarın 10:00 x')).toEqual(['tag', 'priority', 'reminder', 'date', 'time'])
  })
})
