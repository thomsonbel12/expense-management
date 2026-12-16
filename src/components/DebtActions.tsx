"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { deleteDebt, deleteLatestEvent, editDebt, recordPayment, waive, type DebtResult } from "@/app/(app)/so-no/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";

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
  terms: { principal: number; ratePercent: number; startDate: string; note: string };
};

type Sheet = "pay" | "waive" | "edit" | null;
const NETWORK_ERROR = "Chưa kết nối được, bạn kiểm tra mạng rồi thử lại nhé";

function DebtSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  const close = () => {
    ref.current?.close();
    onClose();
  };
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-card bg-card p-0 text-ink shadow-float"
    >
      <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <h2 id={`${id}-t`} className="text-section font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

const inputCls =
  "min-h-11 w-full rounded-control border border-line bg-card px-3 text-body text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tim tabular-nums";

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <label htmlFor={htmlFor} className="mb-1.5 block text-caption font-medium text-muted">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-caption text-muted">{hint}</p>}
    </div>
  );
}

function Footer({ error, pending, submit, onCancel }: { error: string | null; pending: boolean; submit: string; onCancel: () => void }) {
  return (
    <>
      <p role="alert" className="mt-3 min-h-[1.375rem] text-body font-medium text-ra-warn">
        {error}
      </p>
      <div className="mt-2 flex gap-3">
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
function useAction(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<DebtResult>) => {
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
  const [sheet, setSheet] = useState<Sheet>(null);
  const [armed, setArmed] = useState<"latest" | "debt" | null>(null);
  const done = () => {
    setSheet(null);
    setArmed(null);
    router.refresh();
  };
  const direct = useAction(() => {
    done();
  });
  const del = useAction(() => router.replace("/so-no"));
  const closed = p.principal === 0 && p.interest === 0;
  

  return (
    <div className="mx-4 mt-6 space-y-3">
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
      <div className="flex flex-wrap gap-x-2">
        {p.hasEvents ? (
          <button
            type="button"
            disabled={direct.pending}
            onClick={() => (armed === "latest" ? direct.run(() => deleteLatestEvent(p.debtId)) : setArmed("latest"))}
            className="min-h-11 rounded-control px-3 text-body font-semibold text-ra-warn hover:bg-ra-warn/10 disabled:opacity-60"
          >
            {armed === "latest" ? "Bấm lần nữa để xoá lần ghi gần nhất" : "Xoá lần ghi gần nhất"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSheet("edit")}
            className="min-h-11 rounded-control px-3 text-body font-semibold text-tim hover:bg-tim-soft"
          >
            Sửa khoản này
          </button>
        )}
        <button
          type="button"
          disabled={del.pending}
          onClick={() => (armed === "debt" ? del.run(() => deleteDebt(p.debtId)) : setArmed("debt"))}
          className="min-h-11 rounded-control px-3 text-body font-semibold text-ra-warn hover:bg-ra-warn/10 disabled:opacity-60"
        >
          {armed === "debt" ? "Bấm lần nữa để xoá cả khoản" : "Xoá cả khoản nợ"}
        </button>
      </div>
      <p role="alert" className="min-h-[1.375rem] text-body font-medium text-ra-warn">
        {direct.error ?? del.error}
      </p>

      {sheet === "pay" && <PaySheet {...p} onClose={() => setSheet(null)} onDone={done} />}
      {sheet === "waive" && <WaiveSheet {...p} onClose={() => setSheet(null)} onDone={done} />}
      {sheet === "edit" && <EditSheet {...p} onClose={() => setSheet(null)} onDone={done} />}
    </div>
  );
}

type SheetProps = DebtActionsProps & { onClose: () => void; onDone: () => void };

function PaySheet({ debtId, person, direction, today, minDate, totalOwed, onClose, onDone }: SheetProps) {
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
    run(() => recordPayment(debtId, n, date, note.trim()));
  }
  return (
    <DebtSheet title={direction === "lent" ? `${person} trả` : `Trả ${person}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Số tiền" htmlFor={`${id}-a`} hint={`Còn nợ ${formatVnd(totalOwed)} tính đến hôm nay. Lãi được trả trước, phần còn lại trừ vào gốc.`}>
          <div className="flex items-center gap-2">
            <input id={`${id}-a`} inputMode="numeric" autoComplete="off" placeholder="0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} className={`${inputCls} text-row font-semibold`} />
            <Button variant="ghost" onClick={() => setAmount(formatVnd(totalOwed).slice(0, -1))} className="shrink-0 px-3">
              Trả hết
            </Button>
          </div>
        </Field>
        <div className="flex gap-3">
          <div className="w-40 shrink-0">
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
    </DebtSheet>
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
    <input id={`${id}-${idSuffix}`} inputMode="numeric" autoComplete="off" placeholder="0" value={v} onChange={(e) => { set(e.target.value); setError(null); }} className={inputCls} />
  );
  return (
    <DebtSheet title="Điều chỉnh / bỏ qua" onClose={onClose}>
      <p className="mt-2 text-body text-muted">Bỏ một phần lãi hoặc gốc mà không có tiền qua tay. Việc này không tạo khoản thu chi nào.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Bỏ lãi" htmlFor={`${id}-i`} hint={`Tối đa ${formatVnd(interest)}`}>
          {money(waiveInterest, setWaiveInterest, "i")}
        </Field>
        <Field label="Bỏ gốc" htmlFor={`${id}-g`} hint={`Tối đa ${formatVnd(principal)}`}>
          {money(waivePrincipal, setWaivePrincipal, "g")}
        </Field>
        <div className="flex gap-3">
          <div className="w-40 shrink-0">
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
    </DebtSheet>
  );
}

function EditSheet({ debtId, person, terms, onClose, onDone }: SheetProps) {
  const id = useId();
  const [name, setName] = useState(person);
  const [principal, setPrincipal] = useState(formatVnd(terms.principal).slice(0, -1));
  const [rate, setRate] = useState(String(terms.ratePercent).replace(".", ","));
  const [date, setDate] = useState(terms.startDate);
  const [note, setNote] = useState(terms.note);
  const { error, setError, pending, run } = useAction(onDone);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseVndAmount(principal);
    const r = rate.trim() === "" ? 0 : Number(rate.replace("%", "").replace(",", "."));
    if (!name.trim()) return setError("Nhập tên người");
    if (n === null) return setError("Nhập số tiền gốc, ví dụ 2tr");
    if (!Number.isFinite(r) || r < 0 || r > 100) return setError("Lãi suất là số %/tháng, ví dụ 2 hoặc 1,5");
    if (!date) return setError("Chọn ngày");
    run(() => editDebt(debtId, { person: name.trim(), principal: n, ratePercent: r, startDate: date, note: note.trim() }));
  }
  return (
    <DebtSheet title="Sửa khoản này" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Người" htmlFor={`${id}-p`}>
          <input id={`${id}-p`} maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Field label="Số tiền gốc" htmlFor={`${id}-a`}>
              <input id={`${id}-a`} inputMode="numeric" value={principal} onChange={(e) => setPrincipal(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="w-32 shrink-0">
            <Field label="Lãi %/tháng" htmlFor={`${id}-r`}>
              <input id={`${id}-r`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="w-40 shrink-0">
            <Field label="Ngày bắt đầu" htmlFor={`${id}-d`}>
              <input id={`${id}-d`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field label="Ghi chú" htmlFor={`${id}-n`}>
              <input id={`${id}-n`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        <Footer error={error} pending={pending} submit="Lưu" onCancel={onClose} />
      </form>
    </DebtSheet>
  );
}
