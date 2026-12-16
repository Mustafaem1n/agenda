import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToday } from './useToday'

describe('useToday', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 16, 23, 59, 50) }))
  afterEach(() => vi.useRealTimers())

  it('yerel gece yarısında yeni güne geçer', () => {
    const { result } = renderHook(() => useToday())
    expect(result.current).toBe('2026-12-16')
    act(() => { vi.advanceTimersByTime(15000) })
    expect(result.current).toBe('2026-12-17')
  })

  it('sekme görünür olunca tarihi tazeler', () => {
    const { result } = renderHook(() => useToday())
    vi.setSystemTime(new Date(2026, 11, 18, 8, 0))
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(result.current).toBe('2026-12-18')
  })
})
