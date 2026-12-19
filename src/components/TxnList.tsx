"use client";
import EmptyState from "@/components/ui/EmptyState";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HandCoins, PiggyBank } from "lucide-react";
import type { DebtCashRow } from "@/lib/debt/cash-rows";
import ConfirmCard, { type CardOption, type CategoryOption, type SheetRequest, type TxnCard } from "@/components/ConfirmCard";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";
import { formatVndShort } from "@/lib/money";
import { addDays } from "@/lib/dates";
import type { TxnKind } from "@/lib/entries/commit";

export type TxnRow = {
  id: string;
  kind: TxnKind;
  categoryId: string;
  amount: number;
  occurredOn: string;
  note: string;
  source: string;
  /** a receipt photo is stored with it (viewable from the edit card) */
  hasReceipt?: boolean;
  /** bought with this card (Thẻ & trả sau) */
  card?: TxnCard | null;
};

const SAVED_EVENT = "vhy:entry-saved";

/** Tell the list which transaction rows were just saved, so they get the "Đã ghi" stamp. */
export function announceSaved(ids: string[]) {
  if (ids.length) window.dispatchEvent(new CustomEvent<string[]>(SAVED_EVENT, { detail: ids }));
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "Hôm nay";
  if (date === addDays(today, -1)) return "Hôm qua";
  const [, m, d] = date.split("-");
  return `${d}/${m}`;
}

type Day = { date: string; rows: TxnRow[]; debts: DebtCashRow[] };

/** Days newest first; Sổ nợ cash rows join the day they happened on. */
function groupByDay(rows: TxnRow[], debtRows: DebtCashRow[]): Day[] {
  const groups: Day[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last?.date === r.occurredOn) last.rows.push(r);
    else groups.push({ date: r.occurredOn, rows: [r], debts: [] });
  }
  for (const d of debtRows) {
    const g = groups.find((x) => x.date === d.occurredOn);
    if (g) g.debts.push(d);
    else groups.push({ date: d.occurredOn, rows: [], debts: [d] });
  }
  return groups.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Recent transactions grouped by day. Tap a row to edit; interest rows from Sổ nợ are read-only. */
export default function TxnList({
  rows,
  categories,
  cards = [],
  debtRows = [],
  today,
}: {
  rows: TxnRow[];
  categories: CategoryOption[];
  cards?: CardOption[];
  /** Sổ nợ entries that went through the account and savings moves: listed, never added to the day's spend */
  debtRows?: DebtCashRow[];
  today: string;
}) {
  const [stamped, setStamped] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<{ key: number; request: SheetRequest } | null>(null);
  const byId = new Map(categories.map((c) => [c.id, c]));

  useEffect(() => {
    const onSaved = (e: Event) => {
      const ids = (e as CustomEvent<string[]>).detail;
      setStamped(new Set(ids));
      setTimeout(() => setStamped(new Set()), 1000);
    };
    window.addEventListener(SAVED_EVENT, onSaved);
    return () => window.removeEventListener(SAVED_EVENT, onSaved);
  }, []);

  if (rows.length === 0 && debtRows.length === 0) return <EmptyHome />;

  return (
    <>
      {/* the ledger: no panel, a sticky mono date line over each day, ruled rows. overflow-clip keeps
          the sticky lines working while nothing spills sideways */}
      <div className="overflow-clip pb-2">
      {groupByDay(rows, debtRows).map((g) => {
        const spent = g.rows.reduce((sum, r) => (r.kind === "expense" ? sum + r.amount : sum), 0);
        // money that came in that day: income, plus Sổ nợ / savings rows flowing in
        const earned = g.rows.reduce((sum, r) => (r.kind === "income" ? sum + r.amount : sum), 0) + g.debts.reduce((sum, d) => (d.inflow ? sum + d.amount : sum), 0);
        return (
        <section key={g.date} aria-labelledby={`day-${g.date}`}>
          <h2
            id={`day-${g.date}`}
            className="label sticky top-[env(safe-area-inset-top)] z-10 flex items-baseline justify-between border-b border-rule bg-paper px-6 pb-2 pt-6"
          >
            <span>{dayLabel(g.date, today)}</span>
            {(earned > 0 || spent > 0) && (
              <span className="num flex gap-3">
                {earned > 0 && (
                  <span className="text-gain">
                    <span className="sr-only">thu </span>+{formatVndShort(earned)}
                  </span>
                )}
                {spent > 0 && (
                  <span className="text-accent-text">
                    <span className="sr-only">chi </span>−{formatVndShort(spent)}
                  </span>
                )}
              </span>
            )}
          </h2>
          <ul>
            {g.rows.map((r) => {
              const cat = byId.get(r.categoryId);
              const catName = cat?.name ?? "Khác";
              const fromDebt = r.source === "debt";
              // the category goes under the note, unless the note just repeats it
              const showCat = Boolean(r.note) && r.note.toLocaleLowerCase("vi") !== catName.toLocaleLowerCase("vi");
              const viaCard = r.card ? `bằng ${r.card.name}` : null;
              const body = (
                <>
                  <span className="-mt-0.5">
                    <CategoryIcon id={cat?.id} systemKey={cat?.systemKey ?? null} icon={cat?.icon} name={catName} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-row text-ink">{r.note || catName}</span>
                    {(showCat || fromDebt || viaCard) && (
                      <span className="block truncate text-caption italic text-muted">
                        {showCat ? catName : null}
                        {viaCard && <span>{showCat ? `, ${viaCard}` : viaCard.charAt(0).toUpperCase() + viaCard.slice(1)}</span>}
                        {fromDebt && <span>{showCat || viaCard ? ", trong Sổ nợ" : "Trong Sổ nợ"}</span>}
                      </span>
                    )}
                  </span>
                  <Money amount={r.amount} kind={r.kind} className="pt-[0.1875rem]" />
                  {stamped.has(r.id) && (
                    <span
                      aria-hidden
                      className="stamp pointer-events-none absolute right-32 top-1/2 z-10 -mt-3.5 rounded-tag border-2 border-accent bg-paper px-1.5 font-mono text-[0.75rem] font-medium leading-6 text-accent-text"
                    >
                      Đã ghi
                    </span>
                  )}
                </>
              );
              const rowClass = "relative flex min-h-[4.25rem] w-full items-start gap-3.5 px-6 py-3 text-left";
              return (
                <li
                  key={r.id}
                  className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden"
                >
                  {fromDebt ? (
                    <div className={rowClass}>{body}</div>
                  ) : (
                    <button
                      type="button"
                      className={`${rowClass} press-soft hover:bg-accent-wash/60 focus-visible:-outline-offset-2`}
                      onClick={() =>
                        setSheet((s) => ({
                          key: (s?.key ?? 0) + 1,
                          request: {
                            mode: "edit",
                            txn: {
                              id: r.id,
                              kind: r.kind,
                              categoryId: r.categoryId,
                              amount: r.amount,
                              date: r.occurredOn,
                              note: r.note,
                              hasReceipt: r.hasReceipt,
                              card: r.card ?? null,
                            },
                          },
                        }))
                      }
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
            {g.debts.map((d) => (
              <li key={d.key} className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden">
                <Link
                  href={d.href}
                  className="press-soft relative flex min-h-[4.25rem] w-full items-start gap-3.5 px-6 py-3 text-left hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
                >
                  <span aria-hidden className="-mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-rule/60 text-muted">
                    {d.savings ? <PiggyBank size={18} strokeWidth={1.5} /> : <HandCoins size={18} strokeWidth={1.5} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-row text-ink">{d.label}</span>
                    <span className="block truncate text-caption italic text-muted">{d.caption}</span>
                  </span>
                  <Money amount={d.amount} kind={d.inflow ? "income" : "expense"} className="pt-[0.1875rem]" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        );
      })}
      </div>
      {sheet && (
        <ConfirmCard
          key={sheet.key}
          request={sheet.request}
          categories={categories}
          cards={cards}
          today={today}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

/** Open notebook and pen: ink strokes, the line being written in vermilion. */
function EmptyHome() {
  return (
    <EmptyState className="mt-2" title="Chưa có khoản nào" art={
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
        {/* open notebook */}
        <path d="M10 22c14-6 30-6 46 2v62c-16-8-32-8-46-2z" />
        <path d="M102 22c-14-6-30-6-46 2v62c16-8 32-8 46-2z" />
        <path d="M18 36c10-3 21-2 30 2M18 46c10-3 21-2 30 2M18 56c10-3 21-2 30 2M64 38c9-4 20-5 30-2M64 48c9-4 20-5 30-2" />
        {/* the line being written, in vermilion */}
        <path className="text-accent-text" stroke="currentColor" d="M64 58c6-3 11-3 15-2" />
        {/* pen */}
        <path d="M118 30 86 70l-3 9 8-5 32-40z" />
        <path d="m113 36 5 4" />
      </svg>
      }>
        Gõ thử &ldquo;cà phê 25k&rdquo; ở ô bên dưới.
      </EmptyState>
  );
}
