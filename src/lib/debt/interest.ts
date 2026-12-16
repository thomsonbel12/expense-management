import { daysBetween, lastDayOfMonth } from "@/lib/dates";

/** Add `n` calendar months to an ISO date, clamping the day to the target month's end (31/1 + 1 → 28/2). */
export function addMonthsClamped(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  const month = `${String(ty).padStart(4, "0")}-${String(tm).padStart(2, "0")}`;
  const day = Math.min(d, lastDayOfMonth(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

/**
 * Simple interest on `principal` at `rateBp` basis points per month from `from` to `to` (unrounded).
 * Whole calendar months (stepped from `from` with clamping) count as one month each; leftover days ÷ 30.
 * Returns 0 when `to` is not after `from`.
 */
export function accruedInterest(principal: number, rateBp: number, from: string, to: string): number {
  if (to <= from || principal === 0 || rateBp === 0) return 0;
  let months = 0;
  while (addMonthsClamped(from, months + 1) <= to) months++;
  const leftoverDays = daysBetween(addMonthsClamped(from, months), to);
  // principal × (rateBp / 10_000) × (months + leftoverDays / 30), kept in one division for precision.
  return (principal * rateBp * (months * 30 + leftoverDays)) / 300_000;
}
