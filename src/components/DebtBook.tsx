"use client";
import EmptyState from "@/components/ui/EmptyState";

import Link from "next/link";
import { useId, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronRight } from "lucide-react";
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
        <li
          key={r.id}
          className="relative after:absolute after:bottom-0 after:left-[4.25rem] after:right-4 after:h-px after:bg-line last:after:hidden"
        >
          <Link
            href={`/so-no/${r.id}`}
            className="press press-soft flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-tim-soft focus-visible:-outline-offset-2"
          >
            <span
              aria-hidden
              style={{ "--tint": closed ? "var(--t-ink)" : "var(--no)" } as React.CSSProperties}
              className="tile grid size-10 shrink-0 place-items-center rounded-full text-body font-semibold"
            >
              <span className="text-ink">{r.person.trim().charAt(0).toLocaleUpperCase("vi") || "?"}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-row font-medium text-ink">{r.person}</span>
              <span className="block text-caption text-muted">{closed ? "đã xong" : facts(r)}</span>
            </span>
            {!closed && <Money amount={r.totalOwed} kind="debt" />}
            <ChevronRight aria-hidden size={18} className="-mr-1 shrink-0 text-muted" />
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
      {/* both totals first, as two tiles */}
      <dl className="mx-4 grid grid-cols-2 gap-3">
        <Total label="Họ nợ mình" amount={data.totalOwedToMe} icon={<ArrowDownLeft size={16} strokeWidth={2.25} />} />
        <Total label="Mình nợ họ" amount={data.totalIOwe} icon={<ArrowUpRight size={16} strokeWidth={2.25} />} />
      </dl>

      <div role="tablist" aria-label="Loại khoản nợ" className="glass-list mx-4 mt-4 flex rounded-full p-1">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            type="button"
            id={`${id}-${t.value}`}
            aria-selected={tab === t.value}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.value)}
            className={`press min-h-11 flex-1 rounded-full text-body font-semibold ${tab === t.value ? "bg-card text-tim-text shadow-sm dark:bg-tim-soft" : "text-muted hover:text-ink"}`}
          >
            {t.label}
            <span className="num ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-tim-soft px-1.5 text-caption font-semibold text-tim-text">
              {(t.value === "lent" ? data.lent : data.borrowed).length}
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="mt-4">
        {open.length > 0 ? (
          <Rows rows={open} />
        ) : (
          <p className="glass-list mx-4 rounded-card px-4 py-3 text-body text-muted">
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


    </>
  );
}

function Total({ label, amount, icon }: { label: string; amount: number; icon: React.ReactNode }) {
  return (
    <div className="glass-list rounded-card px-4 pb-3.5 pt-3">
      <dt className="flex items-center gap-2 text-caption font-medium text-muted">
        <span aria-hidden style={{ "--tint": "var(--no)" } as React.CSSProperties} className="tile grid size-6 place-items-center rounded-full">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="mt-1.5">
        <Money amount={amount} kind="debt" />
      </dd>
    </div>
  );
}

function EmptyBook() {
  return (
    <EmptyState className="mx-4 mt-6" title="Sổ nợ đang trống" art={
      <svg
        aria-hidden
        viewBox="0 0 128 96"
        className="text-ink"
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
      }>
        Gõ thử{" "}
        &ldquo;cho Tuấn mượn 2tr lãi 2%&rdquo; ở trang chính.
      </EmptyState>
  );
}
