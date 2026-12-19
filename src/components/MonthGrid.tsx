import Link from "next/link";
import { CreditCard, Repeat } from "lucide-react";
import { heatLevel, type GridCell } from "@/lib/calendar";
import { formatVndShort } from "@/lib/money";
import { lunarLabel, toLunar } from "@/lib/lunar";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

// DESIGN.md "Calendar": the day's spending level is a 2px ink rule at the foot of the cell,
// 0 / 25 / 50 / 75 / 100% of the cell's width by the day's expense quantile.
const HEAT = ["", "w-1/4", "w-1/2", "w-3/4", "w-full"] as const;

/**
 * The month as a Monday-first ruled table: serif day numbers, mono figures, a heat rule at the foot.
 * Today carries the vermilion tick; the selected day is washed. Each day links to `?m=…&d=…`.
 */
export default function MonthGrid({
  month,
  weeks,
  selected,
  today,
  cardDueDays = [],
}: {
  month: string;
  weeks: GridCell[][];
  selected: string | null;
  today: string;
  /** day numbers of this month on which a card with something owed is due */
  cardDueDays?: number[];
}) {
  const expenses = weeks.flat().map((c) => c.expense);
  return (
    <div role="grid" aria-label={`Lịch tháng ${Number(month.slice(5, 7))}`} className="mx-2 mt-4">
      <div role="row" className="grid grid-cols-7">
        {WEEKDAYS.map((d) => (
          <div key={d} role="columnheader" className="label pb-1.5 pl-1">
            {d}
          </div>
        ))}
      </div>
      {weeks.map((week, i) => (
        <div key={i} role="row" className="grid grid-cols-7 border-t border-rule [&>*+*]:border-l [&>*+*]:border-rule">
          {week.map((c, j) => {
            if (!c.date) return <div key={j} role="gridcell" aria-hidden className="min-h-[4.75rem]" />;
            const level = heatLevel(c.expense, expenses);
            const isSelected = c.date === selected;
            const isToday = c.date === today;
            const day = Number(c.date.slice(8));
            const cardDue = cardDueDays.includes(day);
            const lunar = toLunar(c.date);
            const marked = lunar.day === 1 || lunar.day === 15; // mùng 1 and rằm
            return (
              <div key={j} role="gridcell" aria-selected={isSelected}>
                <Link
                  href={`/lich?m=${month}&d=${c.date}`}
                  scroll={false}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={`Ngày ${day}${c.expense ? `, chi ${formatVndShort(c.expense)}` : ""}${c.income ? `, thu ${formatVndShort(c.income)}` : ""}${cardDue ? ", thẻ đến hạn" : ""}, âm lịch ${lunar.day}/${lunar.month}`}
                  className={`press-soft relative flex min-h-[4.75rem] flex-col px-1 pb-1 pt-1 focus-visible:-outline-offset-2 ${
                    isSelected ? "bg-accent-wash" : "hover:bg-accent-wash/50"
                  }`}
                >
                  {isToday && <span aria-hidden className="absolute -top-px left-0 h-0.5 w-full bg-accent" />}
                  <span className={`flex items-center justify-between text-[1.0625rem] leading-6 ${isToday ? "text-accent-text" : "text-ink"}`}>
                    <span className="flex items-baseline gap-1">
                      {day}
                      <span data-testid="lunar" className={`num text-[0.5625rem] leading-none ${marked ? "text-accent-text" : "text-muted"}`}>
                        {lunarLabel(lunar)}
                      </span>
                    </span>
                    {(c.dueIcons.length > 0 || cardDue) && (
                      <span className="ml-0.5 flex items-center gap-px">
                        {c.dueIcons.length > 0 && <Repeat aria-hidden size={11} strokeWidth={1.5} className="text-muted" />}
                        {cardDue && <CreditCard aria-hidden size={11} strokeWidth={1.5} className="text-muted" />}
                      </span>
                    )}
                  </span>
                  {c.expense > 0 && <span className="num text-[0.625rem] leading-4 tracking-[-0.03em] min-[380px]:text-[0.65625rem] min-[380px]:tracking-normal text-accent-text">−{formatVndShort(c.expense)}</span>}
                  {c.income > 0 && <span className="num text-[0.625rem] leading-4 tracking-[-0.03em] min-[380px]:text-[0.65625rem] min-[380px]:tracking-normal text-gain">+{formatVndShort(c.income)}</span>}
                  {level > 0 && <span aria-hidden className={`mt-auto h-0.5 bg-ink ${HEAT[level]}`} />}
                </Link>
              </div>
            );
          })}
        </div>
      ))}
      <div className="border-t border-rule" />
    </div>
  );
}
