import CategoryChart from "@/components/CategoryChart";
import MonthsChart from "@/components/MonthsChart";
import MonthStrip from "@/components/MonthStrip";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, monthParam, todayVN } from "@/lib/dates";
import Money from "@/components/ui/Money";
import { averagePerDay, categoryShares, expenseInsight, lastMonths } from "@/lib/stats";
import { monthlyTotals, monthSummary, type Txn } from "@/lib/summary";
import { readAll } from "@/lib/db/read-all";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const month = monthParam(m, monthOf(todayVN()));
  const months = lastMonths(month, 6);
  const from = `${months[0]}-01`;
  const to = `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;

  const [cats, txns] = await Promise.all([
    supabase.from("categories").select("id, name, system_key"),
    // six months can pass the 1000-row cap of one select: read them page by page
    readAll(
      (a, b) =>
        supabase
          .from("transactions")
          .select("id, kind, category_id, amount, occurred_on")
          .gte("occurred_on", from)
          .lte("occurred_on", to)
          .order("occurred_on")
          .order("id")
          .range(a, b),
      "thong-ke",
    ),
  ]);
  if (cats.error) throw new Error(`thong-ke: ${cats.error.message}`);

  const all: Txn[] = txns.map((t) => ({
    id: t.id,
    kind: t.kind as Txn["kind"],
    categoryId: t.category_id,
    amount: t.amount,
    occurredOn: t.occurred_on,
  }));
  const summary = monthSummary(all, month);
  const totals = monthlyTotals(all, months);
  const prevExpense = totals[totals.length - 2].expense;
  const insight = expenseInsight(summary.expense, prevExpense);
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const bars = categoryShares(summary.expenseByCategory).map((s) => {
    const c = catById.get(s.categoryId);
    return { id: s.categoryId, name: c?.name ?? "Khác", systemKey: c?.system_key ?? null, amount: s.amount, percent: s.percent };
  });
  const average = averagePerDay(summary.expense, month, todayVN());
  const isEmpty = !Object.keys(summary.byDay).length;

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`}>
        <MonthStrip path="/thong-ke" month={month} summary={summary} />
      </ScreenHeader>

      <div className="space-y-4 px-4 pt-2">
        {insight && <p className="glass-list rounded-[20px] px-4 py-3 text-body text-ink">{insight}</p>}

        {average && (
          <section aria-labelledby="avg" className="glass-list flex items-center justify-between gap-3 rounded-[20px] px-4 py-3">
            <div>
              <h2 id="avg" className="text-body text-ink">
                Trung bình mỗi ngày
              </h2>
              <p className="text-caption text-muted">chia cho {average.days} ngày</p>
            </div>
            <span data-testid="avg-per-day">
              <Money amount={average.amount} kind="expense" />
            </span>
          </section>
        )}

        {isEmpty ? (
          <EmptyMonth />
        ) : (
          bars.length > 0 && (
            <section aria-labelledby="by-cat" className="glass-list rounded-panel px-4 pb-1 pt-4">
              <h2 id="by-cat" className="mb-1 text-section font-semibold">
                Chi theo nhóm
              </h2>
              <CategoryChart rows={bars} />
            </section>
          )
        )}

        <section aria-labelledby="six" className="glass-list rounded-panel px-4 py-4">
          <h2 id="six" className="mb-3 text-section font-semibold">
            6 tháng gần nhất
          </h2>
          <MonthsChart data={totals} />
        </section>
      </div>
    </>
  );
}

/** Three bars, one with a pencil-purple accent: 1.5px ink strokes, on a glass panel. */
function EmptyMonth() {
  return (
    <section className="glass-list rounded-panel px-5 py-6">
      <svg aria-hidden viewBox="0 0 128 96" className="h-24 w-auto text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 84h100" />
        <rect x="26" y="52" width="20" height="32" rx="3" />
        <rect x="54" y="28" width="20" height="56" rx="3" className="text-tim-text" stroke="currentColor" />
        <rect x="82" y="40" width="20" height="44" rx="3" />
      </svg>
      <p className="mt-4 max-w-[34ch] text-body text-ink">Chưa có giao dịch nào trong tháng này</p>
    </section>
  );
}
