import { formatVnd } from "@/lib/money";

export type MonthFactsInput = {
  month: string; // YYYY-MM
  daysPassed: number;
  daysInMonth: number;
  income: number;
  expense: number;
  prevExpense: number;
  categories: { name: string; amount: number }[]; // expense by category, largest first
  budgets: { name: string; spent: number; budget: number }[];
  /** spending in categories with no budget, largest first (only listed once some category has one) */
  outside?: { name: string; amount: number }[];
};

/** The month in plain lines for the AI note. Totals and category names only: never notes or people. */
export function monthFacts(f: MonthFactsInput): string {
  const lines = [
    `Tháng ${Number(f.month.slice(5, 7))}/${f.month.slice(0, 4)}, đã qua ${f.daysPassed}/${f.daysInMonth} ngày`,
    `Thu: ${formatVnd(f.income)}`,
    `Chi: ${formatVnd(f.expense)}`,
    `Còn lại: ${formatVnd(f.income - f.expense)}`,
  ];
  if (f.prevExpense > 0) lines.push(`Tháng trước chi: ${formatVnd(f.prevExpense)}`);
  if (f.categories.length) {
    lines.push("Chi theo nhóm:");
    for (const c of f.categories) {
      const pct = f.expense > 0 ? Math.round((c.amount / f.expense) * 100) : 0;
      lines.push(`- ${c.name}: ${formatVnd(c.amount)} (${pct}%)`);
    }
  }
  if (f.budgets.length) {
    lines.push("Ngân sách tháng:");
    for (const b of f.budgets) lines.push(`- ${b.name}: đã chi ${formatVnd(b.spent)} / ngân sách ${formatVnd(b.budget)}`);
    if (f.outside?.length) lines.push(`Ngoài ngân sách: ${f.outside.map((o) => `${o.name} ${formatVnd(o.amount)}`).join(", ")}`);
  }
  return lines.join("\n");
}
