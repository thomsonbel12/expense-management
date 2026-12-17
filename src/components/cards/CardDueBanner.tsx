"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import type { DueReminder } from "@/lib/cards";
import { formatVnd } from "@/lib/money";
import PayCardSheet from "./PayCardSheet";

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Cards due within a few days, under the fixed-item prompts and styled like them. */
export default function CardDueBanner({ items, today }: { items: DueReminder[]; today: string }) {
  const router = useRouter();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [paying, setPaying] = useState<DueReminder | null>(null);
  const visible = items.filter((i) => !hidden.has(i.cardId));
  if (visible.length === 0) return null;
  const hide = (id: string) => setHidden((h) => new Set(h).add(id));

  return (
    <>
      <ul aria-label="Thẻ đến hạn" className="mx-6 mt-5 divide-y divide-rule border-y border-rule">
        {visible.map((item) => (
          <li key={item.cardId} className="border-l-2 border-accent py-3.5 pl-4">
            <p className="label">Thẻ & trả sau</p>
            <p className="mt-1 text-body text-ink">
              {item.name} đến hạn {dm(item.dueDate)}: {formatVnd(item.owed)}
            </p>
            <div className="mt-3 flex items-center gap-4">
              <Button onClick={() => setPaying(item)}>Trả</Button>
              <Button variant="ghost" onClick={() => hide(item.cardId)}>
                Để sau
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {paying && (
        <PayCardSheet
          card={{ id: paying.cardId, name: paying.name, owed: paying.owed }}
          today={today}
          onClose={() => setPaying(null)}
          onDone={() => {
            hide(paying.cardId);
            setPaying(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
