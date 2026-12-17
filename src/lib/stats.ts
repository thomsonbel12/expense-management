import { lastDayOfMonth, monthOf } from "./dates";

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** `count` months ending at `month`, oldest first. */
export function lastMonths(month: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(month, i - (count - 1)));
}

export type CategoryShare = { categoryId: string; amount: number; percent: number };

/** Expense categories by amount desc (ties keep input order), with integer percent of the total. */
export function categoryShares(byCategory: Record<string, number>): CategoryShare[] {
  const entries = Object.entries(byCategory).filter(([, amount]) => amount > 0);
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
  return entries
    .map(([categoryId, amount]) => ({ categoryId, amount, percent: Math.round((amount * 100) / total) }))
    .sort((a, b) => b.amount - a.amount);
}

/** One plain sentence comparing this month's expense with last month's; null if there is nothing to compare. */
export function expenseInsight(thisMonth: number, lastMonth: number): string | null {
  if (lastMonth <= 0) return null;
  const pct = Math.round((Math.abs(thisMonth - lastMonth) * 100) / lastMonth);
  if (pct === 0) return "Chi tháng này bằng tháng trước";
  return `Chi tháng này ${thisMonth < lastMonth ? "ít" : "nhiều"} hơn tháng trước ${pct}%`;
}

/**
 * Average expense per day of `month` (YYYY-MM): the month total over the days elapsed
 * (through `today`, YYYY-MM-DD, inclusive) for the current month, over all its days for a past month.
 * Null for a future month. `totalExpense` is the screen's existing expense total.
 */
export function averagePerDay(totalExpense: number, month: string, today: string): { amount: number; days: number } | null {
  const current = monthOf(today);
  if (month > current) return null;
  const days = month === current ? Number(today.slice(8, 10)) : lastDayOfMonth(month);
  return { amount: Math.round(totalExpense / days), days };
}
