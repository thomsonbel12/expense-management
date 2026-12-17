import { monthOf } from "./dates";

/** pending: active recurring expenses not yet posted this month; past: the month is over (nothing is pending) */
export type MonthTotals = { income: number; expense: number; pending: number; past: boolean };
export type SurplusEntry = { kind: "income" | "expense"; amount: number; date: string };

/**
 * The month's surplus (income − expense, as in the hero's "Số dư tháng", minus recurring expenses still to be posted) once `entry` is
 * saved. `totals` are the month's saved totals; when editing, `previous` is the
 * transaction as saved now, so it is taken out first and never counted twice.
 * Returns null when the entry is not a plain income/expense (loans and repayments).
 */
export function surplusAfter(args: {
  month: string;
  totals: MonthTotals;
  entry: SurplusEntry | null;
  previous?: SurplusEntry | null;
}): { before: number; after: number; pending: number } | null {
  const { month, totals, entry, previous } = args;
  if (!entry) return null;
  let { income, expense } = totals;
  const before = income - expense;
  const apply = (e: SurplusEntry, sign: 1 | -1) => {
    if (monthOf(e.date) !== month) return;
    if (e.kind === "income") income += sign * e.amount;
    else expense += sign * e.amount;
  };
  if (previous) apply(previous, -1);
  apply(entry, 1);
  return { before, after: income - expense - totals.pending, pending: totals.pending };
}
