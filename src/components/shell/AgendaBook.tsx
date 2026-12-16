import type { ReactNode } from 'react'
import { BookmarkTabs } from './BookmarkTabs'

export function AgendaBook({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="agenda-book">
      <section className="page page-left paper" aria-label="Sol sayfa">{left}</section>
      <div className="spine" aria-hidden="true" />
      <section className="page page-right paper" aria-label="Sağ sayfa">{right}</section>
      <BookmarkTabs />
    </div>
  )
}
