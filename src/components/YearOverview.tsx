import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import { formatVndShort } from "@/lib/money";
import Money from "@/components/ui/Money";
import { stepClass } from "@/components/MonthStrip";
import type { YearMonth } from "@/lib/stats";

function Leftover({ amount, size }: { amount: number; size: "row" | "stat" }) {
  return <Money amount={amount} kind={amount < 0 ? "loss" : amount === 0 ? "neutral" : "income"} size={size} short={size === "row"} />;
}

/**
 * Năm view: the year's totals as a short ruled statement (thu, chi, then the leftover as a display figure
 * under a rule), then the 12 months as ruled cells of a two-column table. Each cell links to its month.
 */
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
    <div>
      <section aria-labelledby="year-sum" className="px-6 pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="year-sum" className="text-section">
            Năm {year}
          </h2>
          <nav aria-label="Chuyển năm" className="-mr-3 flex">
            <Link href={`/thong-ke?v=nam&y=${year - 1}`} aria-label="Năm trước" className={stepClass}>
              <ChevronLeft aria-hidden size={20} strokeWidth={1.25} />
            </Link>
            <Link href={`/thong-ke?v=nam&y=${year + 1}`} aria-label="Năm sau" className={stepClass}>
              <ChevronRight aria-hidden size={20} strokeWidth={1.25} />
            </Link>
          </nav>
        </div>
        {!empty && (
          <dl data-testid="year-summary" className="mt-3 border-t border-rule">
            <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5">
              <dt className="label">Tổng thu</dt>
              <dd data-testid="year-income">
                <Money amount={totals.income} kind="income" />
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-b-[3px] border-double border-rule py-2.5">
              <dt className="label">Tổng chi</dt>
              <dd data-testid="year-expense">
                <Money amount={totals.expense} kind="expense" />
              </dd>
            </div>
            <div className="flex items-end justify-between gap-3 pb-1 pt-3">
              <dt className="label pb-2.5">Dư cả năm</dt>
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
              <path d="M16 14h96v70H16z" />
              <path d="M16 36h96M44 36v48M72 36v48M100 36v48M16 60h96" />
              <path d="M76 66h20" className="text-accent-text" stroke="currentColor" />
            </svg>
          }
        >
          Cả năm {year} sẽ hiện ở đây khi bạn ghi khoản đầu tiên.
        </EmptyState>
      ) : (
        <section aria-label={`12 tháng của năm ${year}`} className="mx-6 mt-5 border-t border-rule">
          <ul className="grid grid-cols-2">
            {months.map((m, i) => {
              const future = m.month > current;
              const isCurrent = m.month === current;
              return (
                <li key={m.month} className="border-b border-rule odd:border-r odd:pr-4 even:pl-4">
                  <Link
                    href={`/thong-ke?m=${m.month}`}
                    aria-current={isCurrent ? "date" : undefined}
                    data-testid={`tile-${m.month}`}
                    className="press-soft relative flex min-h-[6.5rem] flex-col py-3 focus-visible:-outline-offset-2"
                  >
                    {/* this month: the vermilion tick on the cell's top rule */}
                    {isCurrent && <span aria-hidden className="absolute -top-px left-0 h-0.5 w-6 bg-accent" />}
                    <span className={`label ${isCurrent ? "text-ink" : ""}`}>Tháng {i + 1}</span>
                    {future ? (
                      <span className="num mt-1 text-figure text-muted">
                        <span aria-hidden>—</span>
                        <span className="sr-only">chưa tới</span>
                      </span>
                    ) : !m.hasData ? (
                      <span className="mt-1 text-caption italic text-muted">Chưa có giao dịch</span>
                    ) : (
                      <>
                        <span className="mt-1">
                          <Leftover amount={m.leftover} size="row" />
                        </span>
                        <span className="label mt-auto block pt-1">
                          thu {formatVndShort(m.income)}
                          <br />
                          chi {formatVndShort(m.expense)}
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
