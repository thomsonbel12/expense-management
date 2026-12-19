"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PiggyBank } from "lucide-react";
import Money from "@/components/ui/Money";
import { categoryColor } from "@/components/ui/CategoryIcon";
import type { CategoryOption } from "@/components/ConfirmCard";
import { confirmPending, dismissPending, pendingToSavings } from "@/app/(app)/pending-actions";

export type PendingItem = { id: string; kind: "income" | "expense"; amount: number; occurredOn: string; note: string; word: string };

const CHIP = "press flex min-h-9 min-w-0 items-center rounded-tag border border-rule-strong px-3 text-left text-label text-ink hover:border-ink disabled:opacity-50";
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/**
 * Chờ xác nhận: bank notices that mentioned a skip word (MoMo, tiết kiệm…). One tap records it in a
 * category, as a savings move, or drops it.
 */
export default function PendingBanner({
  items,
  categories,
  savings,
}: {
  items: PendingItem[];
  categories: CategoryOption[];
  savings: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  if (items.length === 0) return null;

  const run = (itemId: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError({ id: itemId, text: res.error });
      else router.refresh();
    });

  return (
    <section aria-labelledby="pending-h" className="mx-6 mt-5 border-y border-rule">
      <h2 id="pending-h" className="label pt-3.5">
        Chờ xác nhận ({items.length})
      </h2>
      <ul className="divide-y divide-rule">
        {items.map((item) => (
          <li key={item.id} aria-label={`Chờ xác nhận ${item.note || "khoản ngân hàng"}`} className="border-l-2 border-accent py-3.5 pl-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words text-body text-ink">{item.note || "Thông báo ngân hàng"}</p>
              <Money amount={item.amount} kind={item.kind} />
            </div>
            <p className="mt-0.5 text-caption italic text-muted">
              {dm(item.occurredOn)}
              {item.word ? `, có chữ “${item.word}”` : ""}. Là {item.kind === "expense" ? "khoản chi" : "khoản thu"} thì chọn nhóm:
            </p>
            <div role="group" aria-label="Chọn nhóm" className="mt-2.5 grid grid-cols-3 gap-2">
              {categories
                .filter((c) => c.kind === item.kind)
                .map((c) => (
                  <button key={c.id} type="button" disabled={pending} onClick={() => run(item.id, () => confirmPending(item.id, c.id))} className={CHIP}>
                    <span aria-hidden className="mr-1.5 inline-block size-2 shrink-0 rounded-full" style={{ background: categoryColor(c) }} />
                    <span className="truncate">{c.name}</span>
                  </button>
                ))}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {savings.map((w) => (
                <button key={w.id} type="button" disabled={pending} onClick={() => run(item.id, () => pendingToSavings(item.id, w.id))} className={CHIP}>
                  <PiggyBank aria-hidden size={14} strokeWidth={1.5} className="mr-1.5 shrink-0" />
                  <span className="truncate">{item.kind === "expense" ? `Gửi vào ${w.name}` : `Rút từ ${w.name}`}</span>
                </button>
              ))}
              <button type="button" disabled={pending} onClick={() => run(item.id, () => dismissPending(item.id))} className={`${CHIP} justify-center text-muted`}>
                Bỏ qua
              </button>
            </div>
            {error?.id === item.id && (
              <p role="alert" className="mt-2 text-caption text-accent-text">
                {error.text}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
