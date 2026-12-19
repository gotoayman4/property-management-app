/**
 * @file numberUtils — shared numeric helpers for the main process.
 */

/** Round a monetary amount to 2 decimal places (avoids floating-point noise). */
export function round2(n: number): number {
  return Math.round(n * 100) / 100
}
