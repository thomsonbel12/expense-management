import Link from "next/link";
import { Equal, TrendingDown, TrendingUp } from "lucide-react";
import CategoryBreakdown from "@/components/CategoryBreakdown";
import CategoryIcon, { categoryColor } from "@/components/ui/CategoryIcon";
import EmptyState from "@/components/ui/EmptyState";
import MonthsChart from "@/components/MonthsChart";
import ViewSwitch from "@/components/ViewSwitch";
import YearOverview from "@/components/YearOverview";
import MonthStrip from "@/components/MonthStrip";
import MonthNote from "@/components/MonthNote";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, monthParam, todayVN } from "@/lib/dates";
import Money from "@/components/ui/Money";
import { averagePerDay, categoryShares, expenseInsight, lastMonths, spendDelta, yearOverview } from "@/lib/stats";
import { formatVndShort } from "@/lib/money";
import { categoryBudgets, monthlyTotals, monthSummary, unbudgetedSpend, type Txn } from "@/lib/summary";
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

  const [cats, note, txns] = await Promise.all([
    supabase.from("categories").select("id, name, system_key, icon, monthly_budget"),
    supabase.from("month_notes").select("body, created_at").eq("month", month).maybeSingle(),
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
  if (note.error) throw new Error(`thong-ke note: ${note.error.message}`);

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
  const toBars = (byCategory: Record<string, number>) =>
    categoryShares(byCategory).map((s) => {
      const c = catById.get(s.categoryId);
      return { id: s.categoryId, name: c?.name ?? "Khác", systemKey: c?.system_key ?? null, icon: c?.icon, amount: s.amount, percent: s.percent };
    });
  const bars = toBars(summary.expenseByCategory);
  const incomeBars = toBars(summary.incomeByCategory);
  const average = averagePerDay(summary.expense, month, todayVN());
  const isEmpty = !Object.keys(summary.byDay).length;
  const top = bars[0];
  const budgets = categoryBudgets(
    summary.expenseByCategory,
    (cats.data ?? []).flatMap((c) => (c.monthly_budget ? [{ categoryId: c.id, budget: c.monthly_budget }] : [])),
  );
  // ok bars in the category's pigment; near or over the budget they turn accent
  const budgetColor = (id: string) => categoryColor({ id, systemKey: catById.get(id)?.system_key ?? null, icon: catById.get(id)?.icon });
  const outside = unbudgetedSpend(summary.expenseByCategory, budgets.map((b) => b.categoryId));

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`}>
        <ViewSwitch view="thang" month={month} year={Number(month.slice(0, 4))} />
        <div className="mt-4">
          <MonthStrip path="/thong-ke" month={month} summary={summary} />
        </div>
      </ScreenHeader>

      {/* the month at a glance: ruled cells, figures in display serif */}
      {average && (
        <section aria-labelledby="avg" className="mx-6 flex items-end justify-between gap-3 border-b border-rule py-5">
          <div className="min-w-0">
            <h2 id="avg" className="label">
              Trung bình mỗi ngày
            </h2>
            <p data-testid="avg-per-day" className="mt-1">
              <Money amount={average.amount} kind="expense" size="stat" />
            </p>
          </div>
          <p className="label shrink-0 pb-2">chia cho {average.days} ngày</p>
        </section>
      )}
      {((delta && insight) || top) && (
        <div className="mx-6 grid grid-cols-2 border-b border-rule [&>section+section]:border-l [&>section+section]:border-rule [&>section+section]:pl-5">
          {delta && insight && (
            <section aria-labelledby="vs" className="flex flex-col py-5 pr-3">
              <h2 id="vs" className="label">
                So với tháng trước
              </h2>
              <p className="mt-auto flex items-baseline gap-1.5 pt-2 text-ink">
                <DeltaIcon direction={delta.direction} />
                <span className="figure text-stat">{delta.percent}%</span>
              </p>
              <p className="text-caption italic text-muted">
                <span className="sr-only">{insight}</span>
                <span aria-hidden>{delta.direction === "less" ? "chi ít hơn" : delta.direction === "more" ? "chi nhiều hơn" : "chi bằng tháng trước"}</span>
              </p>
            </section>
          )}
          {top && (
            <section aria-labelledby="top" className={`flex flex-col py-5 ${delta && insight ? "" : "col-span-2"}`}>
              <h2 id="top" className="label">
                Chi nhiều nhất
              </h2>
              <div className="mt-auto flex items-start gap-3 pt-3">
                <span>
                  <CategoryIcon id={top.id} systemKey={top.systemKey} icon={top.icon} name={top.name} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-row text-ink">{top.name}</p>
                  <p className="label">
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
        (bars.length > 0 || incomeBars.length > 0) && (
          <section aria-labelledby="by-cat" className="px-6 pt-8">
            <h2 id="by-cat" className="text-section">
              Theo nhóm
            </h2>
            <CategoryBreakdown expense={bars} income={incomeBars} />
          </section>
        )
      )}

      {budgets.length > 0 && (
        <section aria-labelledby="budgets" className="px-6 pt-8">
          <h2 id="budgets" className="text-section">
            Ngân sách theo nhóm
          </h2>
          <ul className="mt-3">
            {budgets.map((b) => (
              <li key={b.categoryId} className="border-b border-rule py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-row text-ink">{catById.get(b.categoryId)?.name ?? "Khác"}</span>
                  <span className={`num text-label ${b.status === "ok" ? "text-muted" : "text-accent-text"}`}>
                    {formatVndShort(b.spent)} / {formatVndShort(b.budget)}
                  </span>
                </div>
                <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule">
                  <div
                    className={`h-full ${b.status === "ok" ? "" : "bg-accent"}`}
                    style={{ width: `${Math.min(b.percent, 100)}%`, ...(b.status === "ok" ? { backgroundColor: budgetColor(b.categoryId) } : {}) }}
                  />
                </div>
                {b.status === "over" && <p className="mt-1 text-caption italic text-accent-text">Vượt {formatVndShort(b.spent - b.budget)}</p>}
              </li>
            ))}
          </ul>
          {outside.length > 0 && (
            <div role="group" aria-label="Ngoài ngân sách" className="mt-4">
              <p className="label flex items-baseline justify-between gap-3">
                Ngoài ngân sách
                <span className="num normal-case">{formatVndShort(outside.reduce((n, o) => n + o.spent, 0))}</span>
              </p>
              <ul>
                {outside.map((o) => (
                  <li key={o.categoryId} className="border-b border-rule">
                    <Link href="/cai-dat#danh-muc" className="flex min-h-11 items-baseline justify-between gap-3 py-3">
                      <span className="min-w-0 truncate text-row text-ink">{catById.get(o.categoryId)?.name ?? "Khác"}</span>
                      <span className="num text-label text-muted">{formatVndShort(o.spent)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {!isEmpty && <MonthNote month={month} note={note.data && { body: note.data.body, createdAt: note.data.created_at }} />}

      <section aria-labelledby="six" className="px-6 pb-4 pt-8">
        <h2 id="six" className="mb-4 text-section">
          6 tháng gần nhất
        </h2>
        <MonthsChart data={totals} />
      </section>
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
        <ViewSwitch view="nam" month={month} year={year} />
      </ScreenHeader>
      <YearOverview year={year} months={months} totals={totals} current={monthOf(today)} />
    </>
  );
}

function DeltaIcon({ direction }: { direction: "less" | "more" | "same" }) {
  const Icon = direction === "less" ? TrendingDown : direction === "more" ? TrendingUp : Equal;
  return <Icon aria-hidden size={18} strokeWidth={1.25} className="self-center" />;
}

/** Three bars, the tallest in vermilion: an ink engraving. */
function EmptyMonth() {
  return (
    <EmptyState
      title="Chưa có giao dịch nào"
      art={
        <svg aria-hidden viewBox="0 0 128 96" className="text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 84h100" />
          <path d="M26 84V52h20v32M82 84V40h20v44" />
          <path d="M54 84V28h20v56" className="text-accent-text" stroke="currentColor" />
        </svg>
      }
    >
      Số liệu của tháng sẽ hiện ở đây khi bạn ghi khoản đầu tiên.
    </EmptyState>
  );
}
