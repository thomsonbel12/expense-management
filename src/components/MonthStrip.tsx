import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shiftMonth } from "@/lib/stats";
import { formatVndShort } from "@/lib/money";

const navClass =
  "press grid size-11 place-items-center rounded-full border border-line text-tim-text hover:bg-tim-soft focus-visible:outline-2";

/**
 * Vào / Ra / Còn of a month with the previous/next buttons, on one glass panel
 * (small text never sits straight on the scene). Used by Lịch and Thống kê.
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
    <div className="glass-list flex items-center justify-between gap-2 rounded-card py-2.5 pl-4 pr-2.5">
      <dl className="grid flex-1 grid-cols-3 divide-x divide-line">
        <div className="pr-3">
          <dt className="flex items-center gap-1.5 text-caption text-muted">
            <span aria-hidden className="size-1.5 rounded-full bg-vao" />
            Vào
          </dt>
          <dd className="num text-row font-semibold text-vao">{formatVndShort(summary.income)}</dd>
        </div>
        <div className="px-3">
          <dt className="flex items-center gap-1.5 text-caption text-muted">
            <span aria-hidden className="accent-fill size-1.5 rounded-full" />
            Ra
          </dt>
          <dd className="num text-row font-semibold text-ink">{formatVndShort(summary.expense)}</dd>
        </div>
        <div className="pl-3">
          <dt className="text-caption text-muted">Còn</dt>
          <dd className="num text-row font-semibold text-ink">{formatVndShort(summary.net)}</dd>
        </div>
      </dl>
      <nav aria-label="Chuyển tháng" className="flex gap-1">
        <Link href={`${path}?m=${shiftMonth(month, -1)}`} aria-label="Tháng trước" className={navClass}>
          <ChevronLeft aria-hidden size={22} />
        </Link>
        <Link href={`${path}?m=${shiftMonth(month, 1)}`} aria-label="Tháng sau" className={navClass}>
          <ChevronRight aria-hidden size={22} />
        </Link>
      </nav>
    </div>
  );
}
