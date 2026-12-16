import { format } from 'date-fns'
import { tr } from 'date-fns/locale'
import type { LocalDate } from '../../db/types'
import { fromLocal } from '../../lib/dates'

export function addMonthsLabel(date: LocalDate): string {
  return format(fromLocal(date), 'LLLL yyyy', { locale: tr }).replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))
}
