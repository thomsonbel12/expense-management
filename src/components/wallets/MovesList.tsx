"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Percent, SlidersHorizontal } from "lucide-react";
import Money from "@/components/ui/Money";
import { viDate, type MoveDirection } from "@/lib/wallets";
import type { MoveRow, WalletView } from "./types";
import { MoveSheet } from "./WalletSheets";

const SHOWN = 10;

const LOOK: Record<MoveDirection, { Icon: typeof Percent; title: string; verb: string }> = {
  deposit: { Icon: ArrowDownToLine, title: "Gửi vào", verb: "gửi vào" },
  withdraw: { Icon: ArrowUpFromLine, title: "Rút từ", verb: "rút từ" },
  interest: { Icon: Percent, title: "Lãi", verb: "lãi" },
  adjust: { Icon: SlidersHorizontal, title: "Điều chỉnh", verb: "điều chỉnh" },
};

/** The latest deposits and withdrawals as ruled rows; tapping one opens it to edit or delete. */
export default function MovesList({ rows, savings, today }: { rows: MoveRow[]; savings: WalletView[]; today: string }) {
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<MoveRow | null>(null);
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, SHOWN);

  return (
    <section aria-labelledby="moves-h" className="pt-8">
      <h2 id="moves-h" className="px-6 text-section">
        Gần đây
      </h2>
      <ul className="mt-2 border-t border-rule">
        {shown.map((m) => {
          const { Icon, title, verb } = LOOK[m.direction];
          return (
            <li key={m.id} className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden">
              <button
                type="button"
                onClick={() => setEditing(m)}
                aria-label={`Sửa khoản ${verb} ${m.walletName} ngày ${viDate(m.occurredOn)}`}
                className="press-soft relative flex min-h-[4.25rem] w-full items-start gap-3.5 px-6 py-3 text-left hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
              >
                <Icon aria-hidden size={20} strokeWidth={1.25} className="mt-[0.3125rem] shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-row text-ink">{`${title} ${m.walletName}`}</span>
                  <span className="block break-words text-caption italic text-muted">
                    {viDate(m.occurredOn)}
                    {m.note ? `, ${m.note}` : ""}
                  </span>
                </span>
                <Money amount={m.amount} kind={m.direction === "deposit" || m.direction === "interest" ? "income" : "expense"} className="pt-[0.1875rem]" />
              </button>
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN && (
        <div className="mx-6 border-t border-rule">
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="min-h-12 w-full text-left font-mono text-[0.8125rem] font-medium text-accent-text hover:underline focus-visible:-outline-offset-2"
          >
            {all ? "Chỉ hiện 10 khoản gần nhất" : `Hiện tất cả ${rows.length} khoản`}
          </button>
        </div>
      )}
      {editing && <MoveSheet key={editing.id} wallets={savings} move={editing} today={today} onClose={() => setEditing(null)} />}
    </section>
  );
}
