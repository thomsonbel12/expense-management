"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import { deleteDebt, editDebt, recordPayment, waive } from "@/app/(app)/so-no/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";
import MoneyInput from "@/components/ui/MoneyInput";
import CashToggle from "@/components/ui/CashToggle";

export type DebtActionsProps = {
  debtId: string;
  person: string;
  direction: "lent" | "borrowed";
  today: string;
  /** date of the last event (or the start): payments cannot be dated before it */
  minDate: string;
  principal: number;
  interest: number;
  totalOwed: number;
  hasEvents: boolean;
  terms: { principal: number; ratePercent: number; startDate: string; note: string; cash: boolean; dueDate: string };
  /** a card debt: the account follows the card's payments, so no "Tiền đi qua tài khoản" box */
  isCard: boolean;
};

type SheetKind = "pay" | "waive" | "edit" | null;
const NETWORK_ERROR = "Chưa kết nối được, bạn kiểm tra mạng rồi thử lại nhé";

export const inputCls =
  "field min-h-12 w-full bg-transparent text-[1.0625rem] text-ink focus-visible:outline-none";

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <label htmlFor={htmlFor} className="label block">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-caption italic text-muted">{hint}</p>}
    </div>
  );
}

export function Footer({ error, pending, submit, onCancel }: { error: string | null; pending: boolean; submit: string; onCancel: () => void }) {
  return (
    <>
      <p role="alert" className="mt-3 min-h-6 text-body text-accent-text">
        {error}
      </p>
      <div className="mt-3 flex gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Huỷ
        </Button>
        <Button type="submit" disabled={pending} className="flex-1">
          {pending ? "Đang lưu…" : submit}
        </Button>
      </div>
    </>
  );
}

/** Runs a server action; a network failure becomes an inline error instead of an unhandled rejection. */
export function useAction(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) return setError(res.error);
        onDone();
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  };
  return { error, setError, pending, run };
}

export default function DebtActions(p: DebtActionsProps) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [armed, setArmed] = useState(false);
  const done = () => {
    setSheet(null);
    setArmed(false);
    router.refresh();
  };
  const del = useAction(() => router.replace("/so-no"));
  const closed = p.principal === 0 && p.interest === 0;
  

  return (
    <div className="mx-6 mt-6">
      {!closed && (
        <div className="space-y-3">
          <Button onClick={() => setSheet("pay")} fullWidth>
            {p.direction === "lent" ? "Ghi nhận trả nợ" : "Ghi trả nợ"}
          </Button>
          <Button variant="secondary" onClick={() => setSheet("waive")} fullWidth>
            Điều chỉnh / bỏ qua
          </Button>
        </div>
      )}
      <div className="-ml-2 mt-4 flex flex-wrap gap-x-4">
        <button
          type="button"
          onClick={() => setSheet("edit")}
          className="label min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4"
        >
          Sửa khoản này
        </button>
        <button
          type="button"
          disabled={del.pending}
          onClick={() => (armed ? del.run(() => deleteDebt(p.debtId)) : setArmed(true))}
          className="label min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4 disabled:opacity-60"
        >
          {armed ? "Bấm lần nữa để xoá cả khoản" : "Xoá cả khoản nợ"}
        </button>
      </div>
      {del.error && (
        <p role="alert" className="mt-2 text-body text-accent-text">
          {del.error}
        </p>
      )}

      {sheet === "pay" && <PaySheet {...p} onClose={() => setSheet(null)} onDone={done} />}
      {sheet === "waive" && <WaiveSheet {...p} onClose={() => setSheet(null)} onDone={done} />}
      {sheet === "edit" && <EditSheet {...p} onClose={() => setSheet(null)} onDone={done} />}
    </div>
  );
}

type SheetProps = DebtActionsProps & { onClose: () => void; onDone: () => void };

function PaySheet({ debtId, person, direction, today, minDate, totalOwed, isCard, onClose, onDone }: SheetProps) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [cash, setCash] = useState(false);
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseVndAmount(amount);
    if (n === null) return setError("Nhập số tiền, ví dụ 500k hoặc 1tr2");
    if (!date) return setError("Chọn ngày");
    run(() => recordPayment(debtId, n, date, note.trim(), cash));
  }
  return (
    <Sheet title={direction === "lent" ? `${person} trả` : `Trả ${person}`} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <Field label="Số tiền" htmlFor={`${id}-a`} hint={`Còn nợ ${formatVnd(totalOwed)} tính đến hôm nay. Lãi được trả trước, phần còn lại trừ vào gốc.`}>
          <div className="flex items-center gap-2">
            <MoneyInput id={`${id}-a`} placeholder="0" value={amount} onValueChange={(v) => { setAmount(v); setError(null); }} className={`${inputCls} num`} />
            <Button variant="ghost" onClick={() => setAmount(formatVnd(totalOwed).slice(0, -1))} className="shrink-0 px-3">
              Trả hết
            </Button>
          </div>
        </Field>
        <div className="flex flex-col">
          <div>
            <Field label="Ngày" htmlFor={`${id}-d`}>
              <input id={`${id}-d`} type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field label="Ghi chú" htmlFor={`${id}-n`}>
              <input id={`${id}-n`} maxLength={300} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        {!isCard && <CashToggle id={`${id}-c`} checked={cash} onChange={setCash} />}
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}

function WaiveSheet({ debtId, today, minDate, principal, interest, onClose, onDone }: SheetProps) {
  const id = useId();
  const [waiveInterest, setWaiveInterest] = useState("");
  const [waivePrincipal, setWaivePrincipal] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const optional = (s: string) => (s.trim() === "" || s.trim() === "0" ? 0 : parseVndAmount(s));
    const i = optional(waiveInterest);
    const g = optional(waivePrincipal);
    if (i === null || g === null) return setError("Số tiền chưa đúng, ví dụ 50k hoặc 1tr2");
    if (i + g === 0) return setError("Nhập số lãi hoặc số gốc muốn bỏ");
    if (!date) return setError("Chọn ngày");
    run(() => waive(debtId, { interest: i, principal: g }, date, note.trim()));
  }
  const money = (v: string, set: (s: string) => void, idSuffix: string) => (
    <MoneyInput id={`${id}-${idSuffix}`} placeholder="0" value={v} onValueChange={(x) => { set(x); setError(null); }} className={inputCls} />
  );
  return (
    <Sheet title="Điều chỉnh / bỏ qua" onClose={onClose} canDismiss={() => !pending}>
      <p className="mt-2 text-body italic text-muted">Bỏ một phần lãi hoặc gốc mà không có tiền qua tay. Việc này không tạo khoản thu chi nào.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Bỏ lãi" htmlFor={`${id}-i`} hint={`Tối đa ${formatVnd(interest)}`}>
          {money(waiveInterest, setWaiveInterest, "i")}
        </Field>
        <Field label="Bỏ gốc" htmlFor={`${id}-g`} hint={`Tối đa ${formatVnd(principal)}`}>
          {money(waivePrincipal, setWaivePrincipal, "g")}
        </Field>
        <div className="flex flex-col">
          <div>
            <Field label="Ngày" htmlFor={`${id}-d`}>
              <input id={`${id}-d`} type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field label="Ghi chú" htmlFor={`${id}-n`}>
              <input id={`${id}-n`} maxLength={300} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}

function EditSheet({ debtId, person, terms, isCard, onClose, onDone }: SheetProps) {
  const id = useId();
  const [name, setName] = useState(person);
  const [principal, setPrincipal] = useState(formatVnd(terms.principal).slice(0, -1));
  const [rate, setRate] = useState(String(terms.ratePercent).replace(".", ","));
  const [date, setDate] = useState(terms.startDate);
  const [note, setNote] = useState(terms.note);
  const [cash, setCash] = useState(terms.cash);
  const [due, setDue] = useState(terms.dueDate);
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseVndAmount(principal);
    const r = rate.trim() === "" ? 0 : Number(rate.replace("%", "").replace(",", "."));
    if (!name.trim()) return setError("Nhập tên người");
    if (n === null) return setError("Nhập số tiền gốc, ví dụ 2tr");
    if (!Number.isFinite(r) || r < 0 || r > 100) return setError("Lãi suất là số %/tháng, ví dụ 2 hoặc 1,5");
    if (!date) return setError("Chọn ngày");
    run(() => editDebt(debtId, { person: name.trim(), principal: n, ratePercent: r, startDate: date, note: note.trim(), cash, dueDate: due || null }));
  }
  return (
    <Sheet title="Sửa khoản này" onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <Field label="Người" htmlFor={`${id}-p`}>
          <input id={`${id}-p`} maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Field label="Số tiền gốc" htmlFor={`${id}-a`}>
              <MoneyInput id={`${id}-a`} value={principal} onValueChange={setPrincipal} className={inputCls} />
            </Field>
          </div>
          <div className="w-32 shrink-0">
            <Field label="Lãi %/tháng" htmlFor={`${id}-r`}>
              <input id={`${id}-r`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        <div className="flex flex-col">
          <div>
            <Field label="Ngày bắt đầu" htmlFor={`${id}-d`}>
              <input id={`${id}-d`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div>
            <Field label="Hạn trả (tuỳ chọn)" htmlFor={`${id}-due`}>
              <input id={`${id}-due`} type="date" min={date} value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field label="Ghi chú" htmlFor={`${id}-n`}>
              <input id={`${id}-n`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        {!isCard && <CashToggle id={`${id}-c`} checked={cash} onChange={setCash} />}
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </Sheet>
  );
}
