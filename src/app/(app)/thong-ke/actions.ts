"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { readAll } from "@/lib/db/read-all";
import { lastDayOfMonth, monthOf, todayVN } from "@/lib/dates";
import { lastMonths } from "@/lib/stats";
import { categoryBudgets, monthSummary, unbudgetedSpend, type Txn } from "@/lib/summary";
import { consumeQuota, QuotaExceededError } from "@/lib/ai/quota";
import { monthFacts } from "@/lib/ai/month-facts";
import { writeMonthNote } from "@/lib/ai/report";

type Result = { ok: true } | { ok: false; error: "QUOTA" | "AI_ERROR" | "EMPTY" };

/** Asks Claude for a short note on `month` and stores it, replacing any earlier one. */
export async function writeNote(month: string): Promise<Result> {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "EMPTY" };
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const [prev] = lastMonths(month, 2);
  const [cats, rows] = await Promise.all([
    supabase.from("categories").select("id, name, monthly_budget"),
    readAll(
      (a, b) =>
        supabase
          .from("transactions")
          .select("id, kind, category_id, amount, occurred_on")
          .gte("occurred_on", `${prev}-01`)
          .lte("occurred_on", `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`)
          .order("occurred_on")
          .order("id")
          .range(a, b),
      "month-note",
    ),
  ]);
  if (cats.error) throw new Error(`month-note: ${cats.error.message}`);
  const txns: Txn[] = rows.map((t) => ({ id: t.id, kind: t.kind as Txn["kind"], categoryId: t.category_id, amount: t.amount, occurredOn: t.occurred_on }));
  const s = monthSummary(txns, month);
  if (!Object.keys(s.byDay).length) return { ok: false, error: "EMPTY" };

  try {
    await consumeQuota(user);
  } catch (e) {
    if (e instanceof QuotaExceededError) return { ok: false, error: "QUOTA" };
    console.error("consumeQuota", e);
    return { ok: false, error: "AI_ERROR" };
  }

  const name = new Map((cats.data ?? []).map((c) => [c.id, c.name]));
  const today = todayVN();
  const days = lastDayOfMonth(month);
  const budgets = categoryBudgets(
    s.expenseByCategory,
    (cats.data ?? []).flatMap((c) => (c.monthly_budget ? [{ categoryId: c.id, budget: c.monthly_budget }] : [])),
  );
  const facts = monthFacts({
    month,
    daysPassed: month === monthOf(today) ? Number(today.slice(8, 10)) : days,
    daysInMonth: days,
    income: s.income,
    expense: s.expense,
    prevExpense: monthSummary(txns, prev).expense,
    categories: Object.entries(s.expenseByCategory)
      .filter(([, amount]) => amount > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => ({ name: name.get(id) ?? "Khác", amount })),
    budgets: budgets.map((b) => ({ name: name.get(b.categoryId) ?? "Khác", spent: b.spent, budget: b.budget })),
    outside: unbudgetedSpend(s.expenseByCategory, budgets.map((b) => b.categoryId)).map((o) => ({ name: name.get(o.categoryId) ?? "Khác", amount: o.spent })),
  });

  try {
    const body = await writeMonthNote(facts);
    if (!body) return { ok: false, error: "AI_ERROR" };
    const { error } = await supabase
      .from("month_notes")
      .upsert({ month, body, created_at: new Date().toISOString() }, { onConflict: "user_id,month" });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("writeNote", e);
    return { ok: false, error: "AI_ERROR" };
  }
  revalidatePath("/thong-ke");
  return { ok: true };
}
