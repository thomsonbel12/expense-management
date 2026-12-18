"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Money from "@/components/ui/Money";
import MoneyInput from "@/components/ui/MoneyInput";
import Sheet from "@/components/ui/Sheet";
import CashToggle from "@/components/ui/CashToggle";
import { Field, inputCls, useAction } from "@/components/DebtActions";
import { editEvent } from "@/app/(app)/so-no/actions";
import { editCardPayment } from "@/app/(app)/so-no/the/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";

/** One history row; `id` is any of its events (a Trả thẻ can span several debts). */
export type HistoryRow = { id: string; kind: "payment" | "adjustment"; date: string; amount: number; interest: number; principal: number; note: string; cash: boolean };

const dmy = (d: string) => d.split("-").reverse().join("/");
const amountText = (n: number) => formatVnd(n).slice(0, -1);

/** Lịch sử of a debt or a card, newest first. Tap a row to change or delete it. */
export default function HistoryList({
  rows,
  owner,
  payLabel,
  today,
  showSplit = true,
  cashBox = false,
}: {
  rows: HistoryRow[];
  owner: { debtId: string } | { cardId: string };
  /** "Trả" or "Nhận trả" */
  payLabel: string;
  today: string;
  showSplit?: boolean;
  /** offer "Tiền đi qua tài khoản" on payments (not on card debts) */
  cashBox?: boolean;
}) {
  const [open, setOpen] = useState<HistoryRow | null>(null);
  if (rows.length === 0) return <p className="px-6 py-5 text-body italic text-muted">Chưa có lần trả nào.</p>;
  return (
    <>
      <ul>
        {rows.map((e) => (
          <li key={e.id} className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden">
            <button
              type="button"
              onClick={() => setOpen(e)}
              className="press-soft flex min-h-16 w-full items-start gap-3 px-6 py-3 text-left hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-row text-ink">
                  {e.kind === "payment" ? payLabel : "Bỏ qua"} {dmy(e.date)}
                </span>
                <span className="label block">
                  {[showSplit ? `lãi ${formatVnd(e.interest)}, gốc ${formatVnd(e.principal)}` : null, e.cash ? "qua tài khoản" : null, e.note || null].filter(Boolean).join(", ")}
                </span>
              </span>
              <Money amount={e.amount} kind="debt" className="pt-[0.1875rem]" />
            </button>
          </li>
        ))}
      </ul>
      {open && <EventSheet row={open} owner={owner} payLabel={payLabel} today={today} cashBox={cashBox} onClose={() => setOpen(null)} />}
    </>
  );
}

function EventSheet({
  row,
  owner,
  payLabel,
  today,
  cashBox,
  onClose,
}: {
  cashBox: boolean;
  row: HistoryRow;
  owner: { debtId: string } | { cardId: string };
  payLabel: string;
  today: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const payment = row.kind === "payment";
  const [amount, setAmount] = useState(amountText(row.amount));
  const [date, setDate] = useState(row.date);
  const [note, setNote] = useState(row.note);
  const [cash, setCash] = useState(row.cash);
  const [armed, setArmed] = useState(false);
  const { error, setError, pending, run } = useAction(() => {
    onClose();
    router.refresh();
  });
  const send = (patch: { amount: number; date: string; note: string; cash: boolean } | null) =>
    run(() => ("cardId" in owner ? editCardPayment(owner.cardId, row.id, patch) : editEvent(owner.debtId, row.id, patch)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = payment ? parseVndAmount(amount) : row.amount;
    if (n === null) return setError("Nhập số tiền, ví dụ 500k hoặc 1tr2");
    if (!date) return setError("Chọn ngày");
    send({ amount: n, date, note: note.trim(), cash });
  }

  return (
    <Sheet title={`Sửa lần ${payment ? payLabel.toLocaleLowerCase("vi") : "bỏ qua"}`} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        {payment ? (
          <Field label="Số tiền" htmlFor={`${id}-a`} hint="Các lần trả sau được tính lại lãi và gốc theo.">
            <MoneyInput id={`${id}-a`} value={amount} onValueChange={(v) => { setAmount(v); setError(null); }} className={`${inputCls} num`} />
          </Field>
        ) : (
          <p className="mt-4 text-body text-muted">
            Bỏ qua lãi {formatVnd(row.interest)}, gốc {formatVnd(row.principal)}. Muốn đổi số tiền thì xoá rồi ghi lại.
          </p>
        )}
        <Field label="Ngày" htmlFor={`${id}-d`}>
          <input id={`${id}-d`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Ghi chú" htmlFor={`${id}-n`}>
          <input id={`${id}-n`} maxLength={300} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </Field>
        {payment && cashBox && <CashToggle id={`${id}-c`} checked={cash} onChange={setCash} />}
        <p role="alert" className="mt-3 min-h-6 text-body text-accent-text">
          {error}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <Button variant={armed ? "danger" : "ghost"} disabled={pending} onClick={() => (armed ? send(null) : setArmed(true))} className="px-2">
            {armed ? "Bấm lần nữa để xoá" : "Xoá"}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={pending} className="ml-auto">
            Huỷ
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Đang lưu…" : "Lưu"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
