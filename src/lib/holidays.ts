import type { LocalDate } from '../db/types'
import { addDays } from './dates'

export interface Holiday {
  name: string
  half?: boolean
}

const FIXED: Record<string, Holiday> = {
  '01-01': { name: 'Yılbaşı' },
  '04-23': { name: 'Ulusal Egemenlik ve Çocuk Bayramı' },
  '05-01': { name: 'Emek ve Dayanışma Günü' },
  '05-19': { name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı" },
  '07-15': { name: 'Demokrasi ve Millî Birlik Günü' },
  '08-30': { name: 'Zafer Bayramı' },
  '10-28': { name: 'Cumhuriyet Bayramı Arifesi', half: true },
  '10-29': { name: 'Cumhuriyet Bayramı' },
}

// Dini bayramlar: birinci gün (arife = bir önceki gün, yarım gün).
// Ramazan Bayramı 3 gün, Kurban Bayramı 4 gün.
// Kaynak: Diyanet İşleri Başkanlığı dini günler takvimi.
// DOĞRULANDI (2026, 2027): 2026 ve 2027 Diyanet takvimi.
// DOĞRULANMADI (2028-2030): Diyanet yayını bulunamadı; astronomik hesaba
// dayalı tahmin. Resmî takvim yayımlanınca kontrol edilmeli.
const RAMAZAN_START: Record<number, LocalDate[]> = {
  2026: ['2026-03-20'],
  2027: ['2027-03-09'],
  2028: ['2028-02-27'],
  2029: ['2029-02-15'],
  2030: ['2030-02-05'],
}
const KURBAN_START: Record<number, LocalDate[]> = {
  2026: ['2026-05-27'],
  2027: ['2027-05-16'],
  2028: ['2028-05-05'],
  2029: ['2029-04-24'],
  2030: ['2030-04-14'],
}

const RELIGIOUS = new Map<LocalDate, Holiday[]>()
function addReligious(start: LocalDate, days: number, name: string) {
  const push = (d: LocalDate, h: Holiday) => RELIGIOUS.set(d, [...(RELIGIOUS.get(d) ?? []), h])
  push(addDays(start, -1), { name: `${name} Arifesi`, half: true })
  for (let i = 0; i < days; i++) push(addDays(start, i), { name })
}
for (const starts of Object.values(RAMAZAN_START)) for (const s of starts) addReligious(s, 3, 'Ramazan Bayramı')
for (const starts of Object.values(KURBAN_START)) for (const s of starts) addReligious(s, 4, 'Kurban Bayramı')

export function holidaysOn(date: LocalDate): Holiday[] {
  const out: Holiday[] = []
  const fixed = FIXED[date.slice(5)]
  if (fixed) out.push({ ...fixed })
  for (const h of RELIGIOUS.get(date) ?? []) out.push({ ...h })
  return out
}

export function holidaysInRange(from: LocalDate, to: LocalDate): Map<LocalDate, Holiday[]> {
  const map = new Map<LocalDate, Holiday[]>()
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const h = holidaysOn(d)
    if (h.length) map.set(d, h)
  }
  return map
}
