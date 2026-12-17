import Link from "next/link";
import { Repeat } from "lucide-react";
import { heatLevel, type GridCell } from "@/lib/calendar";
import { formatVndShort } from "@/lib/money";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

// DESIGN.md "Calendar heat": a short bar at the foot of the cell, 0 / 8 / 16 / 24 / 36px by the day's expense
// quantile, in the accent line gradient (a graphic, 3:1 on glass-list in contrast.test.ts). A background tint was tried and dropped: even a
// 10% tint of any token pulls light text on the darkest/brightest art pixels under 4.65:1 (see contrast.test.ts
// for the numbers), so the text stays on the plain glass-list panel and only the bar carries the level.
const HEAT = ["", "w-2", "w-4", "w-6", "w-9"] as const;

/** Month as a Monday-first grid. Each day links to `?m=…&d=…`; heavy spending days get a longer mực tím bar. */
export default function MonthGrid({
  month,
  weeks,
  selected,
  today,
}: {
  month: string;
  weeks: GridCell[][];
  selected: string | null;
  today: string;
}) {
  const expenses = weeks.flat().map((c) => c.expense);
  return (
    <div role="grid" aria-label={`Lịch tháng ${Number(month.slice(5, 7))}`} className="glass-list mx-4 mt-1 rounded-panel px-1 pb-1 pt-3">
      <div role="row" className="mb-1 grid grid-cols-7">
        {WEEKDAYS.map((d) => (
          <div key={d} role="columnheader" className="pb-1 text-center text-caption font-semibold text-muted">
            {d}
          </div>
        ))}
      </div>
      {weeks.map((week, i) => (
        <div key={i} role="row" className="grid grid-cols-7 border-t border-line">
          {week.map((c, j) => {
            if (!c.date) return <div key={j} role="gridcell" aria-hidden className="min-h-[4.5rem]" />;
            const level = heatLevel(c.expense, expenses);
            const isSelected = c.date === selected;
            const day = Number(c.date.slice(8));
            return (
              <div key={j} role="gridcell" aria-selected={isSelected} className="p-px">
                <Link
                  href={`/lich?m=${month}&d=${c.date}`}
                  scroll={false}
                  aria-current={c.date === today ? "date" : undefined}
                  aria-label={`Ngày ${day}${c.expense ? `, chi ${formatVndShort(c.expense)}` : ""}${c.income ? `, thu ${formatVndShort(c.income)}` : ""}`}
                  className={`press flex min-h-[4.5rem] flex-col items-center rounded-control px-0.5 pb-1.5 pt-1 text-caption tabular-nums focus-visible:-outline-offset-2 ${
                    isSelected ? "bg-tim-soft outline-2 -outline-offset-2 outline-tim-text" : ""
                  }`}
                >
                  <span
                    className={`grid size-6 place-items-center rounded-full font-semibold ${
                      c.date === today ? "accent-fill accent-glow text-on-tim" : "text-ink"
                    }`}
                  >
                    {day}
                  </span>
                  {c.expense > 0 && <span className="leading-4 text-ink">−{formatVndShort(c.expense)}</span>}
                  {c.income > 0 && <span className="leading-4 font-semibold text-vao">+{formatVndShort(c.income)}</span>}
                  {c.dueIcons.length > 0 && (
                    <Repeat aria-hidden size={12} strokeWidth={2} className="mt-0.5 text-tim-text" />
                  )}
                  {level > 0 && <span aria-hidden className={`accent-line mt-auto h-1 rounded-full ${HEAT[level]}`} />}
                </Link>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
