import Link from "next/link";
import { Bell, Flame } from "lucide-react";
import CountUp from "@/components/ui/CountUp";
import { formatVndShort } from "@/lib/money";
import { budgetStatus } from "@/lib/summary";
import Sparkline, { deltaShort } from "./Sparkline";

export type HeroData = {
  /** month number, 1-12 */
  monthNumber: number;
  income: number;
  expense: number;
  /** income − expense of the month so far */
  net: number;
  delta: { percent: number; direction: "less" | "more" | "same" } | null;
  /** running expense, one value per day so far */
  spark: { values: number[]; daysInMonth: number; /** last month's running expense per day, null when it had no spend */ prev: number[] | null };
  budget: number | null;
  /** days in a row with an entry (lib/streak) */
  streak: number;
  /** bank notices waiting in Chờ xác nhận */
  pending?: number;
};

const BUDGET_FILL = { ok: "bg-meter", warn: "bg-accent", over: "bg-accent" } as const;

function deltaLine(delta: NonNullable<HeroData["delta"]>): string {
  if (delta.direction === "same") return "Chi bằng cùng kỳ tháng trước";
  return `Chi ${delta.direction === "less" ? "ít" : "nhiều"} hơn ${delta.percent}% so với cùng kỳ tháng trước`;
}

/**
 * The Trang chính hero, set like a broadsheet figure: the month's balance in light display serif, one
 * italic line comparing spending with the same days of last month, the running-spend line, then a ruled
 * three-column table of Vào, Ra and the budget. It is the screen's title and sits inside the navy .band, so
 * every token here is the band's: ink is ivory, Vào is gold, the budget meter amber. All values come from monthSummary.
 */
export default function HomeHero({ data }: { data: HeroData }) {
  const { monthNumber, income, expense, net, delta, spark, budget, streak, pending = 0 } = data;
  const status = budgetStatus(expense, budget);
  const percent = budget && budget > 0 ? Math.round((expense / budget) * 100) : 0;

  return (
    <section aria-labelledby="hero-label" className="mx-6 pb-0 pt-3">
      <div className="-mr-3 flex items-center justify-between gap-3">
        <h1 id="hero-label" className="label flex items-center gap-2">
          Số dư tháng {monthNumber}
          {net < 0 && <span className="rounded-tag bg-accent-wash px-1.5 py-0.5 normal-case text-accent-text">Cháy ví</span>}
        </h1>
        {streak > 1 && (
          <p className="label flex items-center gap-1 normal-case text-gain" aria-label={`Ghi chép ${streak} ngày liên tiếp`}>
            <Flame aria-hidden size={14} strokeWidth={1.5} />
            {streak}
          </p>
        )}
        <Link
          href="/cho-xac-nhan"
          aria-label={pending > 0 ? `Chờ xác nhận: ${pending} khoản` : "Chờ xác nhận"}
          className="relative -my-2 ml-auto grid size-11 shrink-0 place-items-center text-muted hover:text-ink focus-visible:-outline-offset-2"
        >
          <Bell aria-hidden size={20} strokeWidth={1.25} />
          {pending > 0 && (
            <span aria-hidden className="num absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.625rem] leading-4 text-paper">
              {pending > 9 ? "9+" : pending}
            </span>
          )}
        </Link>
      </div>
      <p className="figure text-hero text-ink [font-size:3.25rem] [line-height:3.75rem]">
        <CountUp value={net} />
      </p>
      {delta && <p className="mt-1 text-body italic text-muted">{deltaLine(delta)}</p>}

      <div className="mt-2">
        <Sparkline
          values={spark.values}
          prev={spark.prev}
          daysInMonth={spark.daysInMonth}
          budget={budget}
          delta={delta}
          label={`Chi cộng dồn tháng này ${formatVndShort(expense)}${delta ? `, ${deltaShort(delta)}` : ""}${budget && budget > 0 ? `, ngân sách ${formatVndShort(budget)}` : ""}`}
        />
      </div>

      <dl className="mt-2 grid grid-cols-3 border-t border-rule [&>div+div]:border-l [&>div+div]:border-rule [&>div+div]:pl-3.5 [&>div]:pb-3 [&>div]:pt-2.5">
        <div>
          <dt className="label">Vào</dt>
          <dd className={`num mt-0.5 text-[1.0625rem] ${income > 0 ? "text-gain" : "text-ink"}`}>
            {income > 0 ? "+" : ""}
            {formatVndShort(income)}
          </dd>
        </div>
        <div>
          <dt className="label">Ra</dt>
          <dd className={`num mt-0.5 text-[1.0625rem] ${expense > 0 ? "text-accent-text" : "text-ink"}`}>
            {expense > 0 ? "−" : ""}
            {formatVndShort(expense)}
          </dd>
        </div>
        <div>
          <dt className="label">Ngân sách</dt>
          {status === "none" || budget === null ? (
            <dd>
              <Link
                href="/cai-dat#ngan-sach"
                className="num -my-2.5 inline-flex min-h-11 items-center text-[1.0625rem] text-accent-text underline decoration-1 underline-offset-4"
              >
                Đặt
              </Link>
            </dd>
          ) : (
            <dd>
              <span className={`num mt-0.5 block text-[1.0625rem] ${status === "over" ? "text-accent-text" : "text-ink"}`}>
                {status === "over" ? "Đã vượt" : `${percent}%`}
              </span>
              <span
                role="meter"
                aria-label="Ngân sách tháng"
                aria-valuemin={0}
                aria-valuemax={budget}
                aria-valuenow={Math.min(expense, budget)}
                aria-valuetext={`${percent}% ngân sách ${formatVndShort(budget)}, ${budget - expense >= 0 ? `còn ${formatVndShort(budget - expense)}` : `vượt ${formatVndShort(expense - budget)}`}`}
                className="mr-1 mt-2 block h-0.5 overflow-hidden bg-rule"
              >
                <span className={`block h-full ${BUDGET_FILL[status]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
              </span>
            </dd>
          )}
        </div>
      </dl>
    </section>
  );
}
