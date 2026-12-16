import { useEffect, useState } from 'react'
import type { LocalDate } from '../db/types'
import { toLocalDate } from '../lib/dates'

/** Bugünün yerel tarihi; yerel gece yarısında ve sekme yeniden görünür olunca tazelenir. */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => toLocalDate(new Date()))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const sync = () => setToday(toLocalDate(new Date()))
    const schedule = () => {
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
      timer = setTimeout(() => {
        sync()
        schedule()
      }, midnight.getTime() - now.getTime())
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      sync()
      clearTimeout(timer)
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return today
}
