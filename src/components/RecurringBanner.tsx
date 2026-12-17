"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { announceSaved } from "@/components/TxnList";
import { commitEntry } from "@/app/(app)/entry-actions";
import type { TxnKind } from "@/lib/entries/commit";
import { formatVndShort } from "@/lib/money";
import { SAVE_UNSURE } from "@/lib/network";

/** dueDate: this month's due day of the item (dueDate in src/lib/recurring.ts), the date it is recorded on */
export type DueItem = { id: string; kind: TxnKind; categoryId: string; amount: number; note: string; dueDate: string };

/** One prompt per fixed item that is due and not yet logged this month. */
export default function RecurringBanner({ items, today }: { items: DueItem[]; today: string }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const visible = items.filter((i) => !hidden.has(i.id));
  if (visible.length === 0) return null;
  return (
    <ul aria-label="Khoản cố định đến hạn" className="mx-6 mt-5 divide-y divide-rule border-y border-rule">
      {visible.map((item) => (
        <DueRow key={item.id} item={item} today={today} onDone={() => setHidden((h) => new Set(h).add(item.id))} />
      ))}
    </ul>
  );
}

function DueRow({ item, today, onDone }: { item: DueItem; today: string; onDone: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function log() {
    setError(null);
    startTransition(async () => {
      let res;
      try {
        res = await commitEntry({
          type: "transaction",
          kind: item.kind,
          categoryId: item.categoryId,
          amount: item.amount,
          date: item.dueDate,
          note: item.note,
          source: "recurring",
          recurringItemId: item.id,
        });
      } catch {
        return setError(SAVE_UNSURE);
      }
      if (!res.ok) return setError(res.error);
      announceSaved(res.savedIds);
      onDone();
    });
  }

  return (
    <li className="border-l-2 border-accent py-3.5 pl-4">
      <p className="label">Khoản cố định</p>
      <p className="mt-1 text-body text-ink">
        {item.dueDate === today ? "Hôm nay" : `Ngày ${Number(item.dueDate.slice(8))}`} đóng {item.note} <span className="num text-figure">{formatVndShort(item.amount)}</span>, ghi luôn?
      </p>
      {error && (
        <p role="alert" className="mt-1 text-caption text-accent-text">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-4">
        <Button onClick={log} disabled={pending}>
          {pending ? "Đang ghi…" : "Ghi"}
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={pending}>
          Để sau
        </Button>
      </div>
    </li>
  );
}
