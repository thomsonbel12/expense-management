import { lastDayOfMonth } from "./dates";

export type GridCell = { date: string | null; income: number; expense: number; dueIcons: string[] };

const EMPTY: GridCell = { date: null, income: 0, expense: 0, dueIcons: [] };

/** Weeks Monday to Sunday; days outside the month are `date: null` cells. */
export function buildMonthGrid(
  month: string,
  byDay: Record<string, { income: number; expense: number }>,
  dueByDay: Record<string, string[]>,
): GridCell[][] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const cells: GridCell[] = Array.from({ length: lead }, () => EMPTY);
  for (let d = 1; d <= lastDayOfMonth(month); d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    const t = byDay[date];
    cells.push({ date, income: t?.income ?? 0, expense: t?.expense ?? 0, dueIcons: dueByDay[date] ?? [] });
  }
  while (cells.length % 7 !== 0) cells.push(EMPTY);
  const weeks: GridCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Heat level 0..4: 0 for no spending, else the quartile of this day among the month's spending days. */
export function heatLevel(expense: number, monthExpensesByDay: number[]): 0 | 1 | 2 | 3 | 4 {
  if (expense <= 0) return 0;
  const days = monthExpensesByDay.filter((e) => e > 0);
  if (days.length === 0) return 0;
  const atOrBelow = days.filter((e) => e <= expense).length;
  return Math.min(4, Math.max(1, Math.ceil((atOrBelow / days.length) * 4))) as 1 | 2 | 3 | 4;
}
