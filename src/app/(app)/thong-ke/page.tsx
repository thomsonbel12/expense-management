import { Equal, TrendingDown, TrendingUp } from "lucide-react";
import CategoryChart from "@/components/CategoryChart";
import CategoryIcon from "@/components/ui/CategoryIcon";
import EmptyState from "@/components/ui/EmptyState";
import MonthsChart from "@/components/MonthsChart";
import ViewSwitch from "@/components/ViewSwitch";
import YearOverview from "@/components/YearOverview";
import MonthStrip from "@/components/MonthStrip";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, monthParam, todayVN } from "@/lib/dates";
import Money from "@/components/ui/Money";
import { averagePerDay, categoryShares, expenseInsight, lastMonths, spendDelta, yearOverview } from "@/lib/stats";
import { formatVndShort } from "@/lib/money";
import { monthlyTotals, monthSummary, type Txn } from "@/lib/summary";
import { readAll } from "@/lib/db/read-all";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; v?: string; y?: string }> }) {
  const { m, v, y } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const month = monthParam(m, monthOf(todayVN()));
  if (v === "nam") return <YearView y={y} supabase={supabase} month={month} />;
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
  const delta = spendDelta(summary.expense, prevExpense);
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const bars = categoryShares(summary.expenseByCategory).map((s) => {
    const c = catById.get(s.categoryId);
    return { id: s.categoryId, name: c?.name ?? "Khác", systemKey: c?.system_key ?? null, amount: s.amount, percent: s.percent };
  });
  const average = averagePerDay(summary.expense, month, todayVN());
  const isEmpty = !Object.keys(summary.byDay).length;
  const top = bars[0];

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`}>
        <div className="mb-3 px-2">
          <ViewSwitch view="thang" month={month} year={Number(month.slice(0, 4))} />
        </div>
        <MonthStrip path="/thong-ke" month={month} summary={summary} />
      </ScreenHeader>

      <div className="space-y-4 px-4 pt-1">
        {/* bento: the month at a glance, one glass-list tile each */}
        {(average || delta || top) && (
          <div className="grid grid-cols-2 gap-3">
            {average && (
              <section aria-labelledby="avg" className="glass-list col-span-2 flex items-end justify-between gap-3 rounded-panel px-5 py-4">
                <div className="min-w-0">
                  <h2 id="avg" className="text-caption text-muted">
                    Trung bình mỗi ngày
                  </h2>
                  <p data-testid="avg-per-day" className="mt-1">
                    <Money amount={average.amount} kind="expense" size="stat" />
                  </p>
                </div>
                <p className="shrink-0 pb-1.5 text-caption text-muted">chia cho {average.days} ngày</p>
              </section>
            )}
            {delta && insight && (
              <section aria-labelledby="vs" className="glass-list flex flex-col rounded-panel px-5 py-4">
                <h2 id="vs" className="text-caption text-muted">
                  So với tháng trước
                </h2>
                <p className={`mt-auto flex items-center gap-1.5 pt-2 ${delta.direction === "less" ? "text-vao" : "text-ink"}`}>
                  <DeltaIcon direction={delta.direction} />
                  <span className="num text-screen font-semibold">{delta.percent}%</span>
                </p>
                <p className="text-caption text-muted">
                  <span className="sr-only">{insight}</span>
                  <span aria-hidden>{delta.direction === "less" ? "chi ít hơn" : delta.direction === "more" ? "chi nhiều hơn" : "chi bằng tháng trước"}</span>
                </p>
              </section>
            )}
            {top && (
              <section aria-labelledby="top" className={`glass-list flex flex-col rounded-panel px-5 py-4 ${delta && insight ? "" : "col-span-2"}`}>
                <h2 id="top" className="text-caption text-muted">
                  Chi nhiều nhất
                </h2>
                <div className="mt-auto flex items-center gap-3 pt-3">
                  <CategoryIcon systemKey={top.systemKey} name={top.name} />
                  <div className="min-w-0">
                    <p className="truncate text-row font-medium text-ink">{top.name}</p>
                    <p className="num text-caption text-muted">
                      {formatVndShort(top.amount)}, {top.percent}%
                    </p>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {isEmpty ? (
          <EmptyMonth />
        ) : (
          bars.length > 0 && (
            <section aria-labelledby="by-cat" className="glass-list rounded-panel px-5 pb-1 pt-4">
              <h2 id="by-cat" className="mb-1 text-section font-semibold">
                Chi theo nhóm
              </h2>
              <CategoryChart rows={bars} />
            </section>
          )
        )}

        <section aria-labelledby="six" className="glass-list rounded-panel px-5 py-4">
          <h2 id="six" className="mb-3 text-section font-semibold">
            6 tháng gần nhất
          </h2>
          <MonthsChart data={totals} />
        </section>
      </div>
    </>
  );
}

/** `?y=` as a year 2000-2099, else the current one. */
function yearParam(y: string | undefined, fallback: number): number {
  return y && /^20\d\d$/.test(y) ? Number(y) : fallback;
}

async function YearView({ y, supabase, month }: { y: string | undefined; supabase: Awaited<ReturnType<typeof createServerSupabase>>; month: string }) {
  const today = todayVN();
  const year = yearParam(y, Number(today.slice(0, 4)));
  const rows = await readAll(
    (a, b) =>
      supabase
        .from("transactions")
        .select("id, kind, category_id, amount, occurred_on")
        .gte("occurred_on", `${year}-01-01`)
        .lte("occurred_on", `${year}-12-31`)
        .order("occurred_on")
        .order("id")
        .range(a, b),
    "thong-ke-nam",
  );
  const all: Txn[] = rows.map((t) => ({
    id: t.id,
    kind: t.kind as Txn["kind"],
    categoryId: t.category_id,
    amount: t.amount,
    occurredOn: t.occurred_on,
  }));
  const { months, totals } = yearOverview(all, year);
  return (
    <>
      <ScreenHeader title="Thống kê">
        <div className="px-2">
          <ViewSwitch view="nam" month={month} year={year} />
        </div>
      </ScreenHeader>
      <YearOverview year={year} months={months} totals={totals} current={monthOf(today)} />
    </>
  );
}

function DeltaIcon({ direction }: { direction: "less" | "more" | "same" }) {
  const Icon = direction === "less" ? TrendingDown : direction === "more" ? TrendingUp : Equal;
  return <Icon aria-hidden size={18} strokeWidth={2} />;
}

/** Three bars, one with a pencil-purple accent: 1.5px ink strokes, on a glass panel. */
function EmptyMonth() {
  return (
    <EmptyState
      title="Chưa có giao dịch nào"
      art={
        <svg aria-hidden viewBox="0 0 128 96" className="text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 84h100" />
          <rect x="26" y="52" width="20" height="32" rx="3" />
          <rect x="54" y="28" width="20" height="56" rx="3" className="text-tim-text" stroke="currentColor" />
          <rect x="82" y="40" width="20" height="44" rx="3" />
        </svg>
      }
    >
      Số liệu của tháng sẽ hiện ở đây khi bạn ghi khoản đầu tiên.
    </EmptyState>
  );
}
