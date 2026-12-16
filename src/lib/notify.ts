import { setMeta } from '../db/repo'

export async function maybeAskNotificationPermission(): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'default') return
    // Kullanıcı hareketi içinde, IndexedDB beklenmeden eşzamanlı iste.
    const pending = Notification.requestPermission()
    await setMeta('notificationAsked', true)
    await pending
  } catch {
    /* izin istenemedi; sessizce geç */
  }
}

export function showOSNotification(title: string, body: string): void {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body })
  } catch {
    /* bildirim gösterilemedi */
  }
}
