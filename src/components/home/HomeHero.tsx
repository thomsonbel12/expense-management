import Link from "next/link";
import CountUp from "@/components/ui/CountUp";
import { formatVndShort } from "@/lib/money";
import { budgetStatus } from "@/lib/summary";
import Sparkline from "./Sparkline";

export type HeroData = {
  /** month number, 1-12 */
  monthNumber: number;
  income: number;
  expense: number;
  /** income − expense of the month so far */
  net: number;
  delta: { percent: number; direction: "less" | "more" | "same" } | null;
  /** running expense, one value per day so far */
  spark: { values: number[]; daysInMonth: number };
  budget: number | null;
};

const BUDGET_FILL = { ok: "bg-tim-text", warn: "bg-t-10k", over: "bg-ra-warn" } as const;

function deltaLine(delta: NonNullable<HeroData["delta"]>): string {
  if (delta.direction === "same") return "Chi bằng cùng kỳ tháng trước";
  return `Chi ${delta.direction === "less" ? "ít" : "nhiều"} hơn ${delta.percent}% so với cùng kỳ tháng trước`;
}

/**
 * The Trang chính hero, quiet: the month's balance, one line comparing spending with the same days of last
 * month, a thin running-spend line, then a hairline and a light row of Vào, Ra and the budget. One
 * glass-list panel, so every line of text keeps the proven contrast. All values come from monthSummary.
 */
export default function HomeHero({ data }: { data: HeroData }) {
  const { monthNumber, income, expense, net, delta, spark, budget } = data;
  const status = budgetStatus(expense, budget);
  const percent = budget && budget > 0 ? Math.round((expense / budget) * 100) : 0;

  return (
    <section aria-labelledby="hero-label" className="glass-list mx-4 rounded-panel px-5 pb-4 pt-5">
      <h2 id="hero-label" className="text-body text-muted">
        Số dư tháng {monthNumber}
      </h2>
      <p className="num mt-1 text-hero font-semibold text-ink">
        <CountUp value={net} />
      </p>
      {delta && (
        <p className={`mt-1 text-caption ${delta.direction === "less" ? "text-vao" : "text-muted"}`}>{deltaLine(delta)}</p>
      )}

      {spark.values.some((v) => v > 0) && (
        <div className="mt-5">
          <Sparkline values={spark.values} daysInMonth={spark.daysInMonth} label={`Chi cộng dồn tháng này ${formatVndShort(expense)}`} />
        </div>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-3">
        <div>
          <dt className="text-caption text-muted">Vào</dt>
          <dd className="num text-body font-medium text-vao">
            {income > 0 ? "+" : ""}
            {formatVndShort(income)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Ra</dt>
          <dd className="num text-body font-medium text-ink">
            {expense > 0 ? "−" : ""}
            {formatVndShort(expense)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Ngân sách</dt>
          {status === "none" || budget === null ? (
            <dd>
              <Link href="/cai-dat#ngan-sach" className="-my-3 inline-flex min-h-11 items-center text-body font-medium text-tim-text">
                Đặt
              </Link>
            </dd>
          ) : (
            <dd>
              <span className={`num text-body font-medium ${status === "over" ? "text-ra-warn" : "text-ink"}`}>
                {status === "over" ? "Đã vượt" : `${percent}%`}
              </span>
              <span
                role="meter"
                aria-label="Ngân sách tháng"
                aria-valuemin={0}
                aria-valuemax={budget}
                aria-valuenow={Math.min(expense, budget)}
                aria-valuetext={`${percent}% ngân sách ${formatVndShort(budget)}, ${budget - expense >= 0 ? `còn ${formatVndShort(budget - expense)}` : `vượt ${formatVndShort(expense - budget)}`}`}
                className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line"
              >
                <span className={`bar-grow block h-full rounded-full ${BUDGET_FILL[status]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
              </span>
            </dd>
          )}
        </div>
      </dl>
    </section>
  );
}
