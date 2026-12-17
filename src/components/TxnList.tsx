"use client";
import EmptyState from "@/components/ui/EmptyState";

import { useEffect, useState } from "react";
import ConfirmCard, { type CategoryOption, type SheetRequest } from "@/components/ConfirmCard";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";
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

function groupByDay(rows: TxnRow[]): { date: string; rows: TxnRow[] }[] {
  const groups: { date: string; rows: TxnRow[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last?.date === r.occurredOn) last.rows.push(r);
    else groups.push({ date: r.occurredOn, rows: [r] });
  }
  return groups;
}

/** Recent transactions grouped by day. Tap a row to edit; interest rows from Sổ nợ are read-only. */
export default function TxnList({
  rows,
  categories,
  today,
}: {
  rows: TxnRow[];
  categories: CategoryOption[];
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

  if (rows.length === 0) return <EmptyHome />;

  return (
    <>
      {/* one glass panel for the whole list: one backdrop blur, not one per day.
          overflow-clip (not hidden) so the day chips can stick to the top of the screen */}
      <div className="glass-list mx-4 mt-4 overflow-clip rounded-panel pb-1.5">
      {groupByDay(rows).map((g) => (
        <section key={g.date} aria-labelledby={`day-${g.date}`}>
          {/* the day label sticks while its rows scroll by: a hero-chip, readable over the rows (contrast.test.ts) */}
          <h2 id={`day-${g.date}`} className="pointer-events-none sticky top-[calc(0.5rem+env(safe-area-inset-top))] z-10 px-3 pb-1 pt-3">
            <span className="hero-chip inline-flex min-h-7 items-center rounded-full px-3 text-caption font-semibold text-ink shadow-sm">
              {dayLabel(g.date, today)}
            </span>
          </h2>
          <ul className="px-1.5">
            {g.rows.map((r) => {
              const cat = byId.get(r.categoryId);
              const catName = cat?.name ?? "Khác";
              const fromDebt = r.source === "debt";
              // the category goes under the note, unless the note just repeats it
              const showCat = Boolean(r.note) && r.note.toLocaleLowerCase("vi") !== catName.toLocaleLowerCase("vi");
              const body = (
                <>
                  <CategoryIcon systemKey={cat?.systemKey ?? null} name={catName} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-row font-medium text-ink">{r.note || catName}</span>
                    {(showCat || fromDebt) && (
                      <span className="block truncate text-caption text-muted">
                        {showCat ? catName : null}
                        {fromDebt && <span className="text-no">{showCat ? " trong Sổ nợ" : "Trong Sổ nợ"}</span>}
                      </span>
                    )}
                  </span>
                  <Money amount={r.amount} kind={r.kind} />
                  {stamped.has(r.id) && (
                    <span
                      aria-hidden
                      className="stamp pointer-events-none absolute right-28 z-10 top-1/2 -mt-3.5 rounded-[6px] border-2 border-tim-text bg-tim-soft px-1.5 text-caption font-bold leading-6 text-tim-text"
                    >
                      Đã ghi
                    </span>
                  )}
                </>
              );
              const rowClass =
                "relative flex min-h-16 w-full items-center gap-3 rounded-[1.125rem] px-2.5 py-2 text-left";
              return (
                <li
                  key={r.id}
                  className="relative after:absolute after:bottom-0 after:left-[3.875rem] after:right-2.5 after:h-px after:bg-line last:after:hidden"
                >
                  {fromDebt ? (
                    <div className={rowClass}>{body}</div>
                  ) : (
                    <button
                      type="button"
                      className={`${rowClass} press press-soft hover:bg-tim-soft focus-visible:-outline-offset-2`}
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
          </ul>
        </section>
      ))}
      </div>
      {sheet && (
        <ConfirmCard
          key={sheet.key}
          request={sheet.request}
          categories={categories}
          today={today}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

/** Open notebook and pen: 1.5px ink strokes, one tim accent. */
function EmptyHome() {
  return (
    <EmptyState className="mx-4 mt-5" title="Chưa có khoản nào" art={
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
        {/* the line being written, in mực tím */}
        <path className="text-tim-text" stroke="currentColor" d="M64 58c6-3 11-3 15-2" />
        {/* pen */}
        <path d="M118 30 86 70l-3 9 8-5 32-40z" />
        <path d="m113 36 5 4" />
      </svg>
      }>
        Gõ thử &ldquo;cà phê 25k&rdquo; ở ô bên dưới.
      </EmptyState>
  );
}
