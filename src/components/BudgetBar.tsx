import Link from "next/link";
import { formatVnd } from "@/lib/money";
import { budgetStatus } from "@/lib/summary";

const FILL = { ok: "accent-line", warn: "bg-t-10k", over: "bg-ra-warn" } as const;

/**
 * Month budget meter: the accent gradient while fine, ochre from 80%, red from 100%.
 * `bare`: drawn inside a panel that already is glass (the Trang chính hero), otherwise its own glass-list card.
 */
export default function BudgetBar({ spent, budget, bare = false }: { spent: number; budget: number | null; bare?: boolean }) {
  const status = budgetStatus(spent, budget);
  if (status === "none" || budget === null) {
    return (
      <Link href="/cai-dat#ngan-sach" className="inline-flex min-h-11 items-center text-body font-medium text-tim-text underline-offset-4 hover:underline">
        Đặt ngân sách tháng
      </Link>
    );
  }
  const percent = Math.round((spent / budget) * 100);
  const left = budget - spent;
  return (
    <div className={bare ? "" : "glass-list rounded-card px-4 py-3"}>
      <div
        role="meter"
        aria-label="Ngân sách tháng"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={Math.min(spent, budget)}
        aria-valuetext={`${percent}% ngân sách`}
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div className={`bar-grow h-full rounded-full ${FILL[status]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-caption">
        {status === "over" ? (
          <p className="font-semibold text-ra-warn">Đã vượt ngân sách</p>
        ) : (
          <p className="text-ink">
            <span className="font-semibold tabular-nums">{percent}%</span> ngân sách {formatVnd(budget)}
          </p>
        )}
        <p className="whitespace-nowrap tabular-nums text-muted">
          {left >= 0 ? `Còn ${formatVnd(left)}` : `Vượt ${formatVnd(-left)}`}
        </p>
      </div>
    </div>
  );
}
