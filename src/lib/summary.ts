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
  incomeByCategory: Record<string, number>;
  byDay: Record<string, { income: number; expense: number }>;
};

export function monthSummary(txns: Txn[], month: string): MonthSummary {
  const s: MonthSummary = { income: 0, expense: 0, net: 0, expenseByCategory: {}, incomeByCategory: {}, byDay: {} };
  for (const t of txns) {
    if (monthOf(t.occurredOn) !== month) continue;
    const day = (s.byDay[t.occurredOn] ??= { income: 0, expense: 0 });
    if (t.kind === "income") {
      s.income += t.amount;
      day.income += t.amount;
      s.incomeByCategory[t.categoryId] = (s.incomeByCategory[t.categoryId] ?? 0) + t.amount;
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

/** The month's budget: the sum of the category budgets once any is set, else the one typed in Cài đặt. */
export function overallBudget(categoryBudgets: (number | null)[], typedIn: number | null): number | null {
  const sum = categoryBudgets.reduce<number>((n, b) => n + (b && b > 0 ? b : 0), 0);
  return sum > 0 ? sum : typedIn;
}

export type CategoryBudget = { categoryId: string; spent: number; budget: number; percent: number; status: "ok" | "warn" | "over" };

/** Each budgeted category's month: spent against its budget, fullest first. */
export function categoryBudgets(expenseByCategory: Record<string, number>, budgets: { categoryId: string; budget: number }[]): CategoryBudget[] {
  return budgets
    .map(({ categoryId, budget }) => {
      const spent = expenseByCategory[categoryId] ?? 0;
      return { categoryId, spent, budget, percent: Math.round((spent * 100) / budget), status: budgetStatus(spent, budget) as CategoryBudget["status"] };
    })
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget);
}

/** Spending in categories with no budget ("Ngoài ngân sách"), largest first. */
export function unbudgetedSpend(expenseByCategory: Record<string, number>, budgetedIds: Iterable<string>): { categoryId: string; spent: number }[] {
  const budgeted = new Set(budgetedIds);
  return Object.entries(expenseByCategory)
    .filter(([id, spent]) => spent > 0 && !budgeted.has(id))
    .map(([categoryId, spent]) => ({ categoryId, spent }))
    .sort((a, b) => b.spent - a.spent);
}

/** "Ăn uống: đã dùng 85% ngân sách tháng" / "Ăn uống vượt ngân sách 120k"; null while it is fine or has no budget. */
export function budgetAlertText(name: string, spent: number, budget: number | null, short: (n: number) => string): string | null {
  const status = budgetStatus(spent, budget);
  if (status === "over") return `${name} vượt ngân sách ${short(spent - budget!)}`;
  if (status === "warn") return `${name}: đã dùng ${Math.round((spent * 100) / budget!)}% ngân sách tháng`;
  return null;
}
