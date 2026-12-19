/**
 * @file dateUtils — local-calendar date helpers for the renderer.
 *
 * INTENT: Day keys and day distances must use the user's local calendar day, not UTC
 *         toISOString() slices, which shift to the previous day in positive UTC offsets.
 */

/** Format a Date as YYYY-MM-DD using local calendar fields (mirrors main dateUtils). */
export function toLocalISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Whole-day distance from local today to an ISO date (negative when already past). */
export function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86_400_000)
}
