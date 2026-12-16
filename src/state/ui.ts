import { create } from 'zustand'
import type { ID, LocalDate } from '../db/types'
import { addDays, toLocalDate } from '../lib/dates'

export type Tab = 'calendar' | 'tasks' | 'notes' | 'summary'
export type CalView = 'month' | 'week' | 'day'
export type Overlay = 'palette' | 'shortcuts'

interface UIState {
  tab: Tab
  setTab: (t: Tab) => void
  selectedDate: LocalDate
  setSelectedDate: (d: LocalDate) => void
  calView: CalView
  setCalView: (v: CalView) => void
  selectedTaskId?: ID
  selectedOccDate?: LocalDate
  selectTask: (id?: ID, occDate?: LocalDate) => void
  selectedNoteId?: ID
  selectNote: (id?: ID) => void
  overlay?: Overlay
  setOverlay: (o?: Overlay) => void
  quickAddFocusNonce: number
  focusQuickAdd: () => void
  navigate: (dir: -1 | 1) => void
  goToday: () => void
}

function shiftMonth(date: LocalDate, dir: -1 | 1): LocalDate {
  const [y, m, d] = date.split('-').map(Number)
  const first = new Date(y, m - 1 + dir, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(d, last))
  return toLocalDate(first)
}

export const useUI = create<UIState>((set, get) => ({
  tab: 'calendar',
  setTab: (tab) => set({ tab }),
  selectedDate: toLocalDate(new Date()),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  calView: 'month',
  setCalView: (calView) => set({ calView }),
  selectedTaskId: undefined,
  selectedOccDate: undefined,
  selectTask: (selectedTaskId, selectedOccDate) => set({ selectedTaskId, selectedOccDate }),
  selectedNoteId: undefined,
  selectNote: (selectedNoteId) => set({ selectedNoteId }),
  overlay: undefined,
  setOverlay: (overlay) => set({ overlay }),
  quickAddFocusNonce: 0,
  focusQuickAdd: () => set((s) => ({ quickAddFocusNonce: s.quickAddFocusNonce + 1 })),
  navigate: (dir) => {
    const { calView, selectedDate } = get()
    const next =
      calView === 'month' ? shiftMonth(selectedDate, dir)
      : calView === 'week' ? addDays(selectedDate, 7 * dir)
      : addDays(selectedDate, dir)
    set({ selectedDate: next })
  },
  goToday: () => set({ selectedDate: toLocalDate(new Date()) }),
}))
