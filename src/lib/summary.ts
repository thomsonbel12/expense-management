import { monthOf } from "./dates";

export type Txn = {
  id: string;
  kind: "expense" | "income";
  categoryId: string;
  amount: number;
  occurredOn: string;
};

export type MonthSummary = {
  income: number;
  expense: number;
  net: number;
  expenseByCategory: Record<string, number>;
  byDay: Record<string, { income: number; expense: number }>;
};

export function monthSummary(txns: Txn[], month: string): MonthSummary {
  const s: MonthSummary = { income: 0, expense: 0, net: 0, expenseByCategory: {}, byDay: {} };
  for (const t of txns) {
    if (monthOf(t.occurredOn) !== month) continue;
    const day = (s.byDay[t.occurredOn] ??= { income: 0, expense: 0 });
    if (t.kind === "income") {
      s.income += t.amount;
      day.income += t.amount;
    } else {
      s.expense += t.amount;
      day.expense += t.amount;
      s.expenseByCategory[t.categoryId] = (s.expenseByCategory[t.categoryId] ?? 0) + t.amount;
    }
  }
  s.net = s.income - s.expense;
  return s;
}

export function monthlyTotals(txns: Txn[], months: string[]): { month: string; income: number; expense: number }[] {
  return months.map((month) => {
    const { income, expense } = monthSummary(txns, month);
    return { month, income, expense };
  });
}

export function budgetStatus(spent: number, budget: number | null): "none" | "ok" | "warn" | "over" {
  if (budget === null || budget <= 0) return "none";
  if (spent >= budget) return "over";
  if (spent * 100 >= budget * 80) return "warn";
  return "ok";
}
