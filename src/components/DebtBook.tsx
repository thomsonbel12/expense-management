"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import Money from "@/components/ui/Money";
import type { BookRow } from "@/lib/debt/book";
import { formatVndShort } from "@/lib/money";

export type BookData = {
  lent: BookRow[];
  borrowed: BookRow[];
  closedLent: BookRow[];
  closedBorrowed: BookRow[];
  totalOwedToMe: number;
  totalIOwe: number;
};

type Tab = "lent" | "borrowed";

const TABS: { value: Tab; label: string }[] = [
  { value: "lent", label: "Cho mượn" },
  { value: "borrowed", label: "Đi mượn" },
];

function facts(r: BookRow): string {
  const rate = r.ratePercent > 0 ? `${String(r.ratePercent).replace(".", ",")}%/th` : "không lãi";
  const interest = r.runningInterest > 0 ? `lãi đang chạy ${formatVndShort(r.runningInterest)}` : null;
  return [`gốc còn ${formatVndShort(r.principal)}`, interest, rate].filter(Boolean).join(", ");
}

/** `panel`: its own glass panel; otherwise it sits inside a panel that already is one. */
function Rows({ rows, closed = false, panel = true }: { rows: BookRow[]; closed?: boolean; panel?: boolean }) {
  return (
    <ul className={panel ? "glass-list mx-4 overflow-hidden rounded-panel" : "overflow-hidden"}>
      {rows.map((r) => (
        <li key={r.id} className="border-b border-line last:border-b-0">
          <Link
            href={`/so-no/${r.id}`}
            className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-tim-soft focus-visible:-outline-offset-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-row font-medium text-ink">{r.person}</span>
              <span className="block text-caption text-muted">{closed ? "đã xong" : facts(r)}</span>
            </span>
            {!closed && <Money amount={r.totalOwed} kind="debt" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Two tabs (Cho mượn / Đi mượn), a collapsed "Đã xong" list, and both totals at the foot. */
export default function DebtBook({ data }: { data: BookData }) {
  const [tab, setTab] = useState<Tab>("lent");
  const id = useId();
  const open = tab === "lent" ? data.lent : data.borrowed;
  const closed = tab === "lent" ? data.closedLent : data.closedBorrowed;
  const total = data.lent.length + data.borrowed.length + data.closedLent.length + data.closedBorrowed.length;

  if (total === 0) return <EmptyBook />;

  return (
    <>
      <div role="tablist" aria-label="Loại khoản nợ" className="glass-list mx-4 mt-5 flex rounded-[20px] p-1">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            type="button"
            id={`${id}-${t.value}`}
            aria-selected={tab === t.value}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.value)}
            className={`min-h-11 flex-1 rounded-control text-body font-semibold transition-colors ${tab === t.value ? "bg-card text-tim-text shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {t.label}
            <span className="ml-1.5 text-caption font-medium tabular-nums">
              {(t.value === "lent" ? data.lent : data.borrowed).length}
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="mt-4">
        {open.length > 0 ? (
          <Rows rows={open} />
        ) : (
          <p className="glass-list mx-4 rounded-[20px] px-4 py-3 text-body text-muted">
            {tab === "lent"
              ? "Chưa ai đang nợ bạn. Gõ thử “cho Tuấn mượn 2tr” ở trang chính."
              : "Bạn chưa mượn ai. Gõ thử “mượn Lan 1tr” ở trang chính."}
          </p>
        )}

        {closed.length > 0 && (
          <details className="glass-list group mx-4 mt-5 overflow-hidden rounded-panel">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control px-4 text-body font-semibold text-muted [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden size={18} className="transition-transform group-open:rotate-180" />
              Đã xong ({closed.length})
            </summary>
            <div className="border-t border-line">
              <Rows rows={closed} closed panel={false} />
            </div>
          </details>
        )}
      </div>

      <dl className="glass-list mx-4 mt-6 space-y-2 rounded-[20px] px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-body text-muted">Tổng người khác nợ mình</dt>
          <dd><Money amount={data.totalOwedToMe} kind="debt" /></dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-body text-muted">Tổng mình nợ người khác</dt>
          <dd><Money amount={data.totalIOwe} kind="debt" /></dd>
        </div>
      </dl>
    </>
  );
}

function EmptyBook() {
  return (
    <section className="glass-list mx-4 mt-6 rounded-panel px-5 py-6">
      <svg
        aria-hidden
        viewBox="0 0 128 96"
        className="h-24 w-auto text-ink"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* left hand, giving */}
        <path d="M6 54h16l14-6 20 4c4 1 5 6 1 8l-14 4" />
        <path d="M22 54v24h14l18 4 18-12" />
        {/* right hand, taking */}
        <path d="M122 42h-14l-14 6" />
        <path d="M108 42v24H96" />
        <path d="M94 48l-8 4" />
        {/* the note passing between them, in mực tím */}
        <g className="text-tim-text" stroke="currentColor">
          <path d="M52 16l26-4 5 28-26 4z" />
          <path d="M58 24l14-2M59 30l14-2M60 36l8-1" />
        </g>
      </svg>
      <p className="mt-4 max-w-[34ch] text-body text-ink">
        Chưa có khoản nợ nào. Gõ thử{" "}
        &ldquo;cho Tuấn mượn 2tr lãi 2%&rdquo; ở trang chính.
      </p>
    </section>
  );
}
