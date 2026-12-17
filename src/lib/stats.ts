import { lastDayOfMonth, monthOf } from "./dates";
import { monthSummary, type Txn } from "./summary";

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

/**
 * Straight-line month-end spend if the daily average so far carries on: total / days elapsed × days in the
 * month. Null when there is no spend yet or the month is over (day ≥ days in month), nothing to project.
 */
export function projectedMonthEnd(totalExpense: number, day: number, daysInMonth: number): number | null {
  if (totalExpense <= 0 || day < 1 || day >= daysInMonth) return null;
  return Math.round((totalExpense * daysInMonth) / day);
}

/**
 * Change in spending against the same stretch of last month, for the Trang chính hero chip.
 * Null when last month had no spending in that stretch (nothing to compare with).
 */
export function spendDelta(thisPeriod: number, lastPeriod: number): { percent: number; direction: "less" | "more" | "same" } | null {
  if (lastPeriod <= 0) return null;
  const percent = Math.round((Math.abs(thisPeriod - lastPeriod) * 100) / lastPeriod);
  if (percent === 0) return { percent, direction: "same" };
  return { percent, direction: thisPeriod < lastPeriod ? "less" : "more" };
}

/** The same day of the month in `month` (YYYY-MM), clamped to its last day: "2026-11" and day 31 give "2026-11-30". */
export function sameDayIn(month: string, day: number): string {
  return `${month}-${String(Math.min(day, lastDayOfMonth(month))).padStart(2, "0")}`;
}

/**
 * Running total of expense for days 1..`days` of `month`, from a month summary's byDay; the sparkline
 * of the Trang chính hero draws this (one value per day, the last one equals the total so far).
 */
export function cumulativeExpense(byDay: Record<string, { expense: number }>, month: string, days: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let d = 1; d <= days; d++) {
    sum += byDay[`${month}-${String(d).padStart(2, "0")}`]?.expense ?? 0;
    out.push(sum);
  }
  return out;
}

export type YearMonth = { month: string; income: number; expense: number; leftover: number; hasData: boolean };

/**
 * The 12 months of `year` (thu, chi, dư = thu − chi, same as monthSummary; loans are not Txn rows)
 * with the year totals. `hasData` is true when the month has at least one transaction.
 */
export function yearOverview(txns: Txn[], year: number): { months: YearMonth[]; totals: { income: number; expense: number; leftover: number } } {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const { income, expense } = monthSummary(txns, month);
    const hasData = txns.some((t) => monthOf(t.occurredOn) === month);
    return { month, income, expense, leftover: income - expense, hasData };
  });
  const income = months.reduce((s, m) => s + m.income, 0);
  const expense = months.reduce((s, m) => s + m.expense, 0);
  return { months, totals: { income, expense, leftover: income - expense } };
}
