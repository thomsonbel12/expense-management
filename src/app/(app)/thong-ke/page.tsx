import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import CategoryChart from "@/components/CategoryChart";
import MonthsChart from "@/components/MonthsChart";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, todayVN } from "@/lib/dates";
import { formatVndShort } from "@/lib/money";
import { categoryShares, expenseInsight, lastMonths, shiftMonth } from "@/lib/stats";
import { monthlyTotals, monthSummary, type Txn } from "@/lib/summary";
import { readAll } from "@/lib/db/read-all";
import { createServerSupabase } from "@/lib/supabase/server";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const month = m && MONTH.test(m) ? m : monthOf(todayVN());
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
  const isEmpty = !Object.keys(summary.byDay).length;
  const navClass = "grid size-11 place-items-center rounded-control text-tim hover:bg-tim-soft focus-visible:outline-2";

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`}>
        <div className="flex items-center justify-between gap-3">
          <dl className="grid flex-1 grid-cols-3 gap-2">
            <div>
              <dt className="text-caption text-muted">Vào</dt>
              <dd className="text-row font-semibold tabular-nums text-vao">{formatVndShort(summary.income)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Ra</dt>
              <dd className="text-row font-semibold tabular-nums text-ink">{formatVndShort(summary.expense)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Còn</dt>
              <dd className="text-row font-semibold tabular-nums text-ink">{formatVndShort(summary.net)}</dd>
            </div>
          </dl>
          <nav aria-label="Chuyển tháng" className="-mr-2 flex">
            <Link href={`/thong-ke?m=${shiftMonth(month, -1)}`} aria-label="Tháng trước" className={navClass}>
              <ChevronLeft aria-hidden size={22} />
            </Link>
            <Link href={`/thong-ke?m=${shiftMonth(month, 1)}`} aria-label="Tháng sau" className={navClass}>
              <ChevronRight aria-hidden size={22} />
            </Link>
          </nav>
        </div>
      </ScreenHeader>

      <div className="space-y-8 px-5 pt-6">
        {insight && <p className="rounded-card bg-tim-soft px-4 py-3 text-body text-ink">{insight}</p>}

        {isEmpty ? (
          <EmptyMonth />
        ) : (
          bars.length > 0 && (
            <section aria-labelledby="by-cat">
              <h2 id="by-cat" className="mb-1 text-section font-semibold">
                Chi theo nhóm
              </h2>
              <CategoryChart rows={bars} />
            </section>
          )
        )}

        <section aria-labelledby="six">
          <h2 id="six" className="mb-3 text-section font-semibold">
            6 tháng gần nhất
          </h2>
          <MonthsChart data={totals} />
        </section>
      </div>
    </>
  );
}

/** Three bars, one with a pencil-purple accent: 1.5px ink strokes. */
function EmptyMonth() {
  return (
    <section>
      <svg aria-hidden viewBox="0 0 128 96" className="h-24 w-auto text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 84h100" />
        <rect x="26" y="52" width="20" height="32" rx="3" />
        <rect x="54" y="28" width="20" height="56" rx="3" className="text-tim" stroke="currentColor" />
        <rect x="82" y="40" width="20" height="44" rx="3" />
      </svg>
      <p className="mt-4 max-w-[34ch] text-body text-ink">Chưa có giao dịch nào trong tháng này</p>
    </section>
  );
}
