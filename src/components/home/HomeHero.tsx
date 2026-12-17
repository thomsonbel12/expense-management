import { ArrowDownLeft, ArrowUpRight, Equal, TrendingDown, TrendingUp } from "lucide-react";
import BudgetBar from "@/components/BudgetBar";
import CountUp from "@/components/ui/CountUp";
import { formatSignedVnd, formatVndShort } from "@/lib/money";
import Sparkline from "./Sparkline";

export type HeroData = {
  /** month number, 1-12 */
  monthNumber: number;
  income: number;
  expense: number;
  /** income − expense of the month so far */
  net: number;
  delta: { percent: number; direction: "less" | "more" | "same" } | null;
  spark: { current: number[]; previous: number[]; daysInMonth: number };
  budget: number | null;
};

/** Long amounts step down a size so the balance always fits on one line at 360px. */
function displaySize(text: string): string {
  if (text.length <= 10) return "text-display";
  if (text.length <= 12) return "text-[2.75rem] leading-[3.25rem] tracking-[-0.04em]";
  return "text-[2.25rem] leading-[2.75rem] tracking-[-0.035em]";
}

const DELTA = {
  less: { icon: TrendingDown, word: "ít hơn", tone: "text-vao" },
  more: { icon: TrendingUp, word: "nhiều hơn", tone: "text-ink" },
  same: { icon: Equal, word: "bằng", tone: "text-muted" },
} as const;

/**
 * The Trang chính hero: this month's balance as a big number that counts up, a chip comparing spending with
 * the same days of last month, Vào/Ra pills, the running-spend sparkline and the budget meter, on one
 * glass-list panel (so every line of text keeps the proven contrast).
 */
export default function HomeHero({ data }: { data: HeroData }) {
  const { monthNumber, income, expense, net, delta, spark, budget } = data;
  const d = delta && DELTA[delta.direction];
  const deltaText = delta && (delta.direction === "same" ? "Chi bằng tháng trước" : `Chi ${DELTA[delta.direction].word} ${delta.percent}%`);
  const hasSpark = spark.current.some((v) => v > 0) || spark.previous.some((v) => v > 0);

  return (
    <section aria-labelledby="hero-label" className="glass-list rise-in mx-4 rounded-hero px-5 pb-5 pt-4">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 id="hero-label" className="text-body font-medium text-muted">
          Số dư tháng {monthNumber}
        </h2>
        {d && deltaText && (
          <p
            title={`${deltaText} so với cùng kỳ tháng trước`}
            className={`inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-caption font-semibold shadow-sm ${d.tone}`}
          >
            <d.icon aria-hidden size={14} strokeWidth={2.25} />
            {deltaText}
            <span className="sr-only"> so với cùng kỳ tháng trước</span>
          </p>
        )}
      </div>

      <p className={`num mt-1 font-bold text-ink ${displaySize(formatSignedVnd(net))}`}>
        <CountUp value={net} />
      </p>

      <ul className="mt-3 flex flex-wrap gap-2">
        <li className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3">
          <span aria-hidden className="grid size-7 place-items-center rounded-full bg-vao text-on-ink">
            <ArrowDownLeft size={16} strokeWidth={2.25} />
          </span>
          <span className="text-caption text-muted">Vào</span>
          <span className="num text-body font-semibold text-vao">{income > 0 ? "+" : ""}{formatVndShort(income)}</span>
        </li>
        <li className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3">
          <span aria-hidden className="accent-fill grid size-7 place-items-center rounded-full text-on-tim">
            <ArrowUpRight size={16} strokeWidth={2.25} />
          </span>
          <span className="text-caption text-muted">Ra</span>
          <span className="num text-body font-semibold text-ink">{expense > 0 ? "−" : ""}{formatVndShort(expense)}</span>
        </li>
      </ul>

      {hasSpark && (
        <div className="mt-4">
          <Sparkline
            current={spark.current}
            previous={spark.previous}
            daysInMonth={spark.daysInMonth}
            label={`Chi cộng dồn tháng này ${formatVndShort(expense)}, đường chấm là tháng trước`}
          />
          <div aria-hidden className="mt-1.5 flex items-center gap-4 text-caption text-muted">
            <span className="flex items-center gap-1.5">
              <span className="accent-line h-1 w-4 rounded-full" /> Tháng này
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-muted/60" /> Tháng trước
            </span>
          </div>
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <BudgetBar spent={expense} budget={budget} bare />
      </div>
    </section>
  );
}
