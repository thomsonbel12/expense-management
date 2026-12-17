"use client";

import { useId, useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import { Field, Footer, inputCls } from "@/components/DebtActions";
import { attachDebts, createCard, updateCard } from "@/app/(app)/so-no/the/actions";
import type { Card } from "@/lib/cards";
import { NETWORK_ERROR } from "@/lib/network";

function parsePercent(s: string): number | null {
  const t = s.trim().replace("%", "").replace(",", ".");
  if (t === "") return 0;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/**
 * Thêm thẻ / Sửa thẻ: name, due day (may stay empty) and the late rate (shown only, never charged
 * by the app). After a new card, open "Đi mượn" debts with the same name can be attached to it.
 */
export default function CardSheet({ card, onClose, onDone }: { card?: Card; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [name, setName] = useState(card?.name ?? "");
  const [dueDay, setDueDay] = useState(card?.dueDay ? String(card.dueDay) : "");
  const [rate, setRate] = useState(card ? String(card.lateRateBp / 100).replace(".", ",") : "0");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [attach, setAttach] = useState<{ cardId: string; count: number; name: string } | null>(null);

  function act(fn: () => Promise<void>) {
    setError(null);
    startTransition(async () => {
      try {
        await fn();
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError("Nhập tên thẻ, ví dụ HSBC");
    const day = dueDay.trim() === "" ? null : Number(dueDay);
    if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= 31)) return setError("Ngày đến hạn là số từ 1 đến 31");
    const lateRatePercent = parsePercent(rate);
    if (lateRatePercent === null) return setError("Lãi là số %/tháng, ví dụ 2 hoặc 2,5");
    const input = { name: trimmed, dueDay: day, lateRatePercent };
    act(async () => {
      if (card) {
        const res = await updateCard(card.id, input);
        if (!res.ok) return setError(res.error);
        return onDone();
      }
      const res = await createCard(input);
      if (!res.ok) return setError(res.error);
      if (res.attachable > 0) return setAttach({ cardId: res.id, count: res.attachable, name: trimmed });
      onDone();
    });
  }

  if (attach) {
    return (
      <Sheet title="Gắn nợ cũ" onClose={onDone} canDismiss={() => !pending}>
        <p className="mt-4 text-body text-ink">
          Gắn {attach.count} khoản nợ {attach.name} đang có vào thẻ này?
        </p>
        <p role="alert" className="mt-3 min-h-6 text-body text-accent-text">
          {error}
        </p>
        <div className="mt-3 flex gap-3">
          <Button variant="secondary" onClick={onDone} disabled={pending}>
            Không
          </Button>
          <Button
            className="flex-1"
            disabled={pending}
            onClick={() =>
              act(async () => {
                const res = await attachDebts(attach.cardId);
                if (!res.ok) return setError(res.error);
                onDone();
              })
            }
          >
            {pending ? "Đang lưu…" : "Gắn vào"}
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={card ? "Sửa thẻ" : "Thêm thẻ"} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <Field label="Tên thẻ" htmlFor={`${id}-name`} hint="Ví dụ HSBC, SPaylater">
          <input
            id={`${id}-name`}
            maxLength={40}
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            className={inputCls}
          />
        </Field>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Field label="Ngày đến hạn" htmlFor={`${id}-due`} hint="Trong tháng, để trống nếu không có">
              <input
                id={`${id}-due`}
                inputMode="numeric"
                autoComplete="off"
                placeholder="10"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
                className={`${inputCls} num`}
              />
            </Field>
          </div>
          <div className="w-36 shrink-0">
            <Field label="Lãi khi trễ %/tháng" htmlFor={`${id}-rate`}>
              <input id={`${id}-rate`} inputMode="decimal" autoComplete="off" value={rate} onChange={(e) => setRate(e.target.value)} className={`${inputCls} num`} />
            </Field>
          </div>
        </div>
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}
