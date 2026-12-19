/**
 * @file dateUtils.test — tests for renderer local-calendar date helpers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { daysUntil, toLocalISODate } from '../dateUtils'

describe('toLocalISODate', () => {
  it('formats local calendar fields as YYYY-MM-DD', () => {
    expect(toLocalISODate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
  })

  it('pads single-digit month and day', () => {
    expect(toLocalISODate(new Date(2026, 2, 9, 23, 59))).toBe('2026-03-09')
  })
})

describe('daysUntil', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns positive, zero, and negative day distances from local today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 6, 15, 12, 0))
    expect(daysUntil('2026-07-20')).toBe(5)
    expect(daysUntil('2026-07-15')).toBe(0)
    expect(daysUntil('2026-07-10')).toBe(-5)
  })
})
