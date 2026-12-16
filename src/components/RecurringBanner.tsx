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
    <ul className="glass-list mx-4 mt-4 divide-y divide-line overflow-hidden rounded-[20px]">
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
    <li className="px-4 py-3">
      <p className="text-body text-ink">
        {item.dueDate === today ? "Hôm nay" : `Ngày ${Number(item.dueDate.slice(8))}`} đóng {item.note} {formatVndShort(item.amount)}, ghi luôn?
      </p>
      {error && (
        <p role="alert" className="mt-1 text-caption font-medium text-ra-warn">
          {error}
        </p>
      )}
      <div className="mt-2 flex gap-2">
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
