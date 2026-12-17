import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import { formatVndShort } from "@/lib/money";
import Money from "@/components/ui/Money";
import type { YearMonth } from "@/lib/stats";

const navClass = "press grid size-11 place-items-center rounded-full text-ink hover:bg-tim-soft focus-visible:outline-2";

function Leftover({ amount, size }: { amount: number; size: "row" | "stat" }) {
  return <Money amount={amount} kind={amount < 0 ? "loss" : amount === 0 ? "neutral" : "income"} size={size} short={size === "row"} />;
}

/** Năm view: year summary on one panel, then the 12 months as links on one panel (one blur layer each). */
export default function YearOverview({
  year,
  months,
  totals,
  current,
}: {
  year: number;
  months: YearMonth[];
  totals: { income: number; expense: number; leftover: number };
  /** today's YYYY-MM */
  current: string;
}) {
  const empty = months.every((m) => !m.hasData);
  return (
    <div className="space-y-4 px-4 pt-1">
      <section aria-labelledby="year-sum" className="glass-list rounded-panel py-3 pl-5 pr-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="year-sum" className="text-section font-semibold">
            Năm {year}
          </h2>
          <nav aria-label="Chuyển năm" className="flex">
            <Link href={`/thong-ke?v=nam&y=${year - 1}`} aria-label="Năm trước" className={navClass}>
              <ChevronLeft aria-hidden size={22} />
            </Link>
            <Link href={`/thong-ke?v=nam&y=${year + 1}`} aria-label="Năm sau" className={navClass}>
              <ChevronRight aria-hidden size={22} />
            </Link>
          </nav>
        </div>
        {!empty && (
        <dl data-testid="year-summary" className="mt-1 space-y-2 pr-3">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-body text-muted">Tổng thu</dt>
            <dd data-testid="year-income">
              <Money amount={totals.income} kind="income" />
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-body text-muted">Tổng chi</dt>
            <dd data-testid="year-expense">
              <Money amount={totals.expense} kind="expense" />
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
            <dt className="text-body font-medium">Dư cả năm</dt>
            <dd data-testid="year-leftover">
              <Leftover amount={totals.leftover} size="stat" />
            </dd>
          </div>
        </dl>
        )}
      </section>

      {empty ? (
        <EmptyState
          title="Chưa có giao dịch nào"
          art={
            <svg aria-hidden viewBox="0 0 128 96" className="text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <rect x="16" y="14" width="96" height="70" rx="8" />
              <path d="M16 36h96M44 36v48M72 36v48" />
              <rect x="76" y="50" width="32" height="30" rx="4" className="text-tim-text" stroke="currentColor" />
            </svg>
          }
        >
          Cả năm {year} sẽ hiện ở đây khi bạn ghi khoản đầu tiên.
        </EmptyState>
      ) : (
        <section aria-label={`12 tháng của năm ${year}`} className="glass-list rounded-panel p-2">
          <ul className="grid grid-cols-2 gap-1">
            {months.map((m, i) => {
              const future = m.month > current;
              const isCurrent = m.month === current;
              return (
                <li key={m.month}>
                  <Link
                    href={`/thong-ke?m=${m.month}`}
                    aria-current={isCurrent ? "date" : undefined}
                    data-testid={`tile-${m.month}`}
                    className={`press-soft flex min-h-16 flex-col gap-0.5 rounded-tile px-3 py-3 focus-visible:outline-2 ${
                      isCurrent ? "ring-1 ring-tim-text" : ""
                    } ${future ? "opacity-60" : ""}`}
                  >
                    <span className="text-caption font-medium text-muted">Tháng {i + 1}</span>
                    {future ? (
                      <span className="num text-row font-medium text-muted">
                        <span aria-hidden>—</span>
                        <span className="sr-only">chưa tới</span>
                      </span>
                    ) : !m.hasData ? (
                      <span className="text-caption text-muted">Chưa có giao dịch</span>
                    ) : (
                      <>
                        <Leftover amount={m.leftover} size="row" />
                        <span className="num block text-caption text-muted">
                          Thu {formatVndShort(m.income)}
                          <br />
                          Chi {formatVndShort(m.expense)}
                        </span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

