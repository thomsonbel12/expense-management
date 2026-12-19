"use client";

import { useId, useState } from "react";
import Button from "@/components/ui/Button";
import MoneyInput from "@/components/ui/MoneyInput";
import Sheet from "@/components/ui/Sheet";
import { Field, Footer, inputCls, useAction } from "@/components/DebtActions";
import { addCardItem, payCard } from "@/app/(app)/so-no/the/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";
import { cardPhrase } from "@/lib/cards";

const amountText = (n: number) => (n > 0 ? formatVnd(n).slice(0, -1) : "");

/** Trả thẻ: the amount starts at what is owed; the server spreads it over the card's items, oldest first. */
export default function PayCardSheet({
  card,
  today,
  onClose,
  onDone,
}: {
  card: { id: string; name: string; owed: number };
  today: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const [amount, setAmount] = useState(amountText(card.owed));
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseVndAmount(amount);
    if (n === null) return setError("Nhập số tiền, ví dụ 500k hoặc 1tr2");
    if (!date) return setError("Chọn ngày");
    run(() => payCard(card.id, n, date, note.trim()));
  }

  return (
    <Sheet title={`Trả ${cardPhrase(card.name)}`} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <Field label="Số tiền" htmlFor={`${id}-a`} hint={`Đang nợ ${formatVnd(card.owed)}. Món cũ được trả trước.`}>
          <div className="flex items-center gap-2">
            <MoneyInput
              id={`${id}-a`}
              placeholder="0"
              value={amount}
              onValueChange={(v) => {
                setAmount(v);
                setError(null);
              }}
              className={`${inputCls} num`}
            />
            <Button variant="ghost" onClick={() => setAmount(amountText(card.owed))} className="shrink-0 px-3">
              Trả hết
            </Button>
          </div>
        </Field>
        <Field label="Ngày" htmlFor={`${id}-d`}>
          <input id={`${id}-d`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Ghi chú" htmlFor={`${id}-n`}>
          <input id={`${id}-n`} maxLength={300} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </Field>
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}

/** Thêm món: a charge on the card with no expense behind it. */
export function AddItemSheet({ card, today, onClose, onDone }: { card: { id: string; name: string }; today: string; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseVndAmount(amount);
    if (n === null) return setError("Nhập số tiền, ví dụ 500k hoặc 1tr2");
    if (!date) return setError("Chọn ngày");
    run(() => addCardItem(card.id, n, date, note.trim()));
  }

  return (
    <Sheet title={`Thêm món vào ${cardPhrase(card.name)}`} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <Field label="Số tiền" htmlFor={`${id}-a`}>
          <MoneyInput id={`${id}-a`} placeholder="0" value={amount} onValueChange={(v) => { setAmount(v); setError(null); }} className={`${inputCls} num`} />
        </Field>
        <Field label="Ngày" htmlFor={`${id}-d`}>
          <input id={`${id}-d`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Ghi chú" htmlFor={`${id}-n`}>
          <input id={`${id}-n`} maxLength={300} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </Field>
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}
