import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shiftMonth } from "@/lib/stats";
import { formatVndShort } from "@/lib/money";

export const stepClass =
  "press grid size-11 place-items-center rounded-tag text-ink hover:text-accent-text focus-visible:-outline-offset-2";

/**
 * Vào / Ra / Còn of a month as three ruled columns, with the previous/next month steps at the end.
 * Sits in the screen header of Lịch and Thống kê.
 */
export default function MonthStrip({
  path,
  month,
  summary,
}: {
  path: "/lich" | "/thong-ke";
  month: string;
  summary: { income: number; expense: number; net: number };
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dl className="grid flex-1 grid-cols-3 [&>div+div]:border-l [&>div+div]:border-rule [&>div+div]:pl-3">
        <div className="pr-3">
          <dt className="label">Vào</dt>
          <dd className="num text-figure text-ink">{formatVndShort(summary.income)}</dd>
        </div>
        <div className="pr-3">
          <dt className="label">Ra</dt>
          <dd className="num text-figure text-ink">{formatVndShort(summary.expense)}</dd>
        </div>
        <div>
          <dt className="label">Còn</dt>
          <dd className={`num text-figure ${summary.net < 0 ? "text-accent-text" : "text-ink"}`}>{formatVndShort(summary.net)}</dd>
        </div>
      </dl>
      <nav aria-label="Chuyển tháng" className="-mr-3 flex">
        <Link href={`${path}?m=${shiftMonth(month, -1)}`} aria-label="Tháng trước" className={stepClass}>
          <ChevronLeft aria-hidden size={20} strokeWidth={1.25} />
        </Link>
        <Link href={`${path}?m=${shiftMonth(month, 1)}`} aria-label="Tháng sau" className={stepClass}>
          <ChevronRight aria-hidden size={20} strokeWidth={1.25} />
        </Link>
      </nav>
    </div>
  );
}
