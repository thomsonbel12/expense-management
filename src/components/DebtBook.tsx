"use client";
import EmptyState from "@/components/ui/EmptyState";

import Link from "next/link";
import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import Money from "@/components/ui/Money";
import type { BookRow } from "@/lib/debt/book";
import { formatVndShort } from "@/lib/money";

export type BookData = {
  lent: BookRow[];
  borrowed: BookRow[];
  closedLent: BookRow[];
  closedBorrowed: BookRow[];
  held: BookRow[];
  closedHeld: BookRow[];
  totalHeld: number;
  totalOwedToMe: number;
  totalIOwe: number;
};

type Tab = "lent" | "borrowed" | "held";

const TABS: { value: Tab; label: string }[] = [
  { value: "lent", label: "Cho mượn" },
  { value: "borrowed", label: "Đi mượn" },
  { value: "held", label: "Giữ hộ" },
];

const OPEN = { lent: "lent", borrowed: "borrowed", held: "held" } as const;
const CLOSED = { lent: "closedLent", borrowed: "closedBorrowed", held: "closedHeld" } as const;
const EMPTY: Record<Tab, string> = {
  lent: "Chưa ai đang nợ bạn. Gõ thử “cho Tuấn mượn 2tr” ở trang chính.",
  borrowed: "Bạn chưa mượn ai. Gõ thử “mượn Lan 1tr” ở trang chính.",
  held: "Tiền người khác gửi bạn cầm, ví dụ bạn chuyển để trả thẻ giùm. Gõ thử “giữ hộ Nam 500k” ở trang chính.",
};

function facts(r: BookRow): string {
  const rate = r.ratePercent > 0 ? `${String(r.ratePercent).replace(".", ",")}%/th` : "không lãi";
  const interest = r.runningInterest > 0 ? `lãi đang chạy ${formatVndShort(r.runningInterest)}` : null;
  const due = r.dueDate ? `${r.overdue ? "quá hạn" : "hạn"} ${r.dueDate.slice(8, 10)}/${r.dueDate.slice(5, 7)}` : null;
  return [`gốc còn ${formatVndShort(r.principal)}`, interest, rate, due].filter(Boolean).join(", ");
}

/** Ruled rows: an initial in a hairline circle, the person in serif, the terms in mono, the total owed. */
function Rows({ rows, closed = false, panel = true }: { rows: BookRow[]; closed?: boolean; panel?: boolean }) {
  return (
    <ul className={panel ? "border-t border-rule" : ""}>
      {rows.map((r) => (
        <li
          key={r.id}
          className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden"
        >
          <Link
            href={`/so-no/${r.id}`}
            className="press-soft flex min-h-[4.5rem] items-center gap-3.5 px-6 py-3 hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
          >
            <span
              aria-hidden
              className={`grid size-10 shrink-0 place-items-center rounded-full border text-row italic leading-none ${closed ? "border-rule text-muted" : "border-rule-strong text-ink"}`}
            >
              {r.person.trim().charAt(0).toLocaleUpperCase("vi") || "?"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-row text-ink">{r.person}</span>
              <span className={`label block ${!closed && r.overdue ? "text-accent-text" : ""}`}>{closed ? "đã xong" : facts(r)}</span>
            </span>
            {!closed && <Money amount={r.totalOwed} kind="debt" />}
            <ChevronRight aria-hidden size={16} strokeWidth={1.25} className="-mr-1 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Three tabs (Cho mượn / Đi mượn / Giữ hộ), a collapsed "Đã xong" list, and both totals at the foot. */
export default function DebtBook({
  data,
  cards,
  hasCards = false,
}: {
  data: BookData;
  /** the "Thẻ & trả sau" section, between the totals and the tabs */
  cards?: React.ReactNode;
  hasCards?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("lent");
  const id = useId();
  const open = data[OPEN[tab]];
  const closed = data[CLOSED[tab]];
  const total = (["lent", "borrowed", "closedLent", "closedBorrowed", "held", "closedHeld"] as const).reduce((n, k) => n + data[k].length, 0);

  if (total === 0 && !hasCards) {
    return (
      <>
        <EmptyBook />
        {cards}
      </>
    );
  }

  return (
    <>
      {/* both totals first, as two tiles */}
      <dl className="mx-6 grid grid-cols-2 border-b border-rule [&>div+div]:border-l [&>div+div]:border-rule [&>div+div]:pl-5">
        <Total label="Họ nợ mình" amount={data.totalOwedToMe} />
        <Total label="Mình nợ họ" amount={data.totalIOwe} />
      </dl>
      {data.totalHeld > 0 && (
        <p className="mx-6 mt-2 text-caption italic text-muted">Đang giữ hộ {formatVndShort(data.totalHeld)}: tiền của người khác, không tính là nợ hay thu chi.</p>
      )}

      {cards}

      <div role="tablist" aria-label="Loại khoản nợ" className="mx-6 mt-5 flex gap-6">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            type="button"
            id={`${id}-${t.value}`}
            aria-selected={tab === t.value}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.value)}
            className={`min-h-11 border-b-2 text-[1.0625rem] focus-visible:-outline-offset-2 ${tab === t.value ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
            <span className="num ml-1.5 text-label text-muted">
              {data[OPEN[t.value]].length}
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {open.length > 0 ? (
          <Rows rows={open} />
        ) : (
          <p className="border-t border-rule px-6 py-5 text-body italic text-muted">
            {EMPTY[tab]}
          </p>
        )}

        {closed.length > 0 && (
          <details className="group mt-6 border-t border-rule">
            <summary className="label flex min-h-12 cursor-pointer list-none items-center gap-2 px-6 hover:text-ink [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden size={14} strokeWidth={1.5} className="transition-transform group-open:rotate-180" />
              Đã xong ({closed.length})
            </summary>
            <div className="border-t border-rule">
              <Rows rows={closed} closed panel={false} />
            </div>
          </details>
        )}
      </div>


    </>
  );
}

function Total({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="py-5 pr-3">
      <dt className="label">{label}</dt>
      <dd className="mt-1">
        <Money amount={amount} kind="debt" size="stat" className="text-[1.875rem]! leading-10!" />
      </dd>
    </div>
  );
}

function EmptyBook() {
  return (
    <EmptyState className="mt-2" title="Sổ nợ đang trống" art={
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
        <g className="text-accent-text" stroke="currentColor">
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
