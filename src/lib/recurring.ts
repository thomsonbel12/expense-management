import { lastDayOfMonth, monthOf } from "./dates";

export type RecurringItem = {
  id: string;
  kind: "expense" | "income";
  categoryId: string;
  amount: number;
  dayOfMonth: number;
  note: string;
  active: boolean;
};

export function dueDate(item: RecurringItem, month: string): string {
  const day = Math.min(item.dayOfMonth, lastDayOfMonth(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

export function dueRecurring(items: RecurringItem[], loggedItemIdsThisMonth: Set<string>, today: string): RecurringItem[] {
  const month = monthOf(today);
  return items.filter((i) => i.active && !loggedItemIdsThisMonth.has(i.id) && dueDate(i, month) <= today);
}
