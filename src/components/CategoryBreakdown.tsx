"use client";

import { useState } from "react";
import CategoryChart, { type CategoryBar } from "@/components/CategoryChart";
import CategoryDonut from "@/components/CategoryDonut";
import { categoryColor } from "@/components/ui/CategoryIcon";

const TABS = [
  { kind: "expense", label: "Chi tiêu", total: "Tổng chi" },
  { kind: "income", label: "Thu nhập", total: "Tổng thu" },
] as const;

/** Thống kê's "Theo nhóm": a Chi tiêu / Thu nhập switch over a ring of shares and the ruled bars. */
export default function CategoryBreakdown({ expense, income }: { expense: CategoryBar[]; income: CategoryBar[] }) {
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const rows = kind === "expense" ? expense : income;
  const tab = TABS.find((t) => t.kind === kind)!;
  return (
    <>
      <div role="group" aria-label="Loại" className="mt-3 flex gap-6">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            aria-pressed={kind === t.kind}
            onClick={() => setKind(t.kind)}
            className={`min-h-11 border-b-2 text-[1.0625rem] focus-visible:-outline-offset-2 ${
              kind === t.kind ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-body italic text-muted">Tháng này chưa có khoản {kind === "expense" ? "chi" : "thu"} nào.</p>
      ) : (
        <>
          <CategoryDonut
            label={tab.total}
            total={rows.reduce((n, r) => n + r.amount, 0)}
            rows={rows.map((r) => ({ id: r.id, amount: r.amount, color: categoryColor(r) }))}
          />
          <CategoryChart rows={rows} kind={kind} />
        </>
      )}
    </>
  );
}
