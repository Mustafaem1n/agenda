import type { ReactNode } from 'react'

export function Stamp({ tone = 'accent', children }: { tone?: 'accent' | 'ink'; children: ReactNode }) {
  return <span className={`stamp stamp-${tone}`}>{children}</span>
}
