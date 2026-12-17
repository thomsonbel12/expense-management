"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { CircleAlert, Info, ReceiptText } from "lucide-react";
import Button from "@/components/ui/Button";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";
import MoneyInput from "@/components/ui/MoneyInput";
import { useSheetDrag } from "@/components/ui/useSheetDrag";
import { commitEntry, deleteTransaction, monthTotals, receiptUrl, updateTransaction } from "@/app/(app)/entry-actions";
import type { ParsedEntry } from "@/lib/ai/schema";
import type { EntryDraft, TxnDraft, TxnKind, TxnSource } from "@/lib/entries/commit";
import { monthOf } from "@/lib/dates";
import { formatVnd, parseVndAmount } from "@/lib/money";
import { surplusAfter, type MonthTotals } from "@/lib/surplus";
import { NETWORK_ERROR, SAVE_UNSURE } from "@/lib/network";

export type CategoryOption = { id: string; name: string; kind: TxnKind; systemKey: string | null };

export type SheetRequest =
  | {
      mode: "create";
      entry: ParsedEntry | null;
      /** shown above the form, e.g. when AI is out of quota */
      notice?: string;
      /** what the user typed, echoed as "bạn gõ: …" */
      typed?: string;
      receiptPath?: string;
      source: TxnSource;
    }
  | { mode: "edit"; txn: TxnDraft & { id: string; hasReceipt?: boolean } };

export type SheetResult =
  /** unsure: a save was sent but its answer was lost, so it may have gone through */
  | { saved: false; unsure?: boolean }
  /** receiptDropped: the entry was saved as a debt, which has no photo, so the upload is unused */
  | { saved: true; savedIds: string[]; message: string; receiptDropped?: boolean };

type Mode = "expense" | "income" | "lend" | "borrow" | "repaid" | "repay";

const MODES: { value: Mode; label: string }[] = [
  { value: "expense", label: "Chi" },
  { value: "income", label: "Thu" },
  { value: "lend", label: "Cho mượn" },
  { value: "borrow", label: "Đi mượn" },
  { value: "repaid", label: "Nhận trả nợ" },
  { value: "repay", label: "Trả nợ" },
];

type Field = "type" | "amount" | "category" | "person" | "rate" | "date" | "note";

// ParsedEntry.uncertainFields names → form fields
const UNCERTAIN: Record<string, Field> = {
  type: "type",
  kind: "type",
  direction: "type",
  amount: "amount",
  categoryName: "category",
  person: "person",
  monthlyRatePercent: "rate",
  date: "date",
  note: "note",
  merchant: "note",
};

type Form = {
  mode: Mode;
  amount: string;
  categoryId: string;
  person: string;
  rate: string;
  date: string;
  note: string;
};

const amountText = (n: number | null | undefined) => (n ? formatVnd(n).slice(0, -1) : "");

function initialForm(req: SheetRequest, categories: CategoryOption[], today: string): Form {
  if (req.mode === "edit") {
    const t = req.txn;
    return { mode: t.kind, amount: amountText(t.amount), categoryId: t.categoryId, person: "", rate: "0", date: t.date, note: t.note };
  }
  const e = req.entry;
  const empty: Form = { mode: "expense", amount: "", categoryId: "", person: "", rate: "0", date: today, note: "" };
  if (!e || e.type === "unclear") return empty;
  const base = { ...empty, amount: amountText(e.amount), date: e.date ?? today, note: e.note ?? e.merchant ?? "", person: e.person ?? "" };
  if (e.type === "transaction") {
    const kind = e.kind ?? "expense";
    const cat = categories.find((c) => c.kind === kind && c.name === e.categoryName);
    return { ...base, mode: kind, categoryId: cat?.id ?? "" };
  }
  if (e.type === "debt_open") {
    return {
      ...base,
      mode: e.direction === "borrowed" ? "borrow" : "lend",
      rate: e.monthlyRatePercent ? String(e.monthlyRatePercent).replace(".", ",") : "0",
    };
  }
  return { ...base, mode: e.direction === "borrowed" ? "repay" : "repaid" };
}

function parseRate(s: string): number | null {
  const t = s.trim().replace("%", "").replace(",", ".");
  if (t === "") return 0;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

const SAVED_MESSAGE: Record<Mode, string> = {
  expense: "Đã lưu",
  income: "Đã lưu",
  lend: "Đã lưu khoản cho mượn",
  borrow: "Đã lưu khoản đi mượn",
  repaid: "Đã ghi nhận trả nợ",
  repay: "Đã ghi trả nợ",
};

/**
 * The confirm card: a bottom sheet with the AI's reading (or an empty form) to check
 * before anything is saved. Edit mode adds Xoá. Uses <dialog> for focus trap and Escape.
 */
export default function ConfirmCard({
  request,
  categories,
  today,
  onClose,
}: {
  request: SheetRequest;
  categories: CategoryOption[];
  today: string;
  onClose: (result: SheetResult) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form>(() => initialForm(request, categories, today));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const [unsure, setUnsure] = useState(false);
  const id = useId();
  const totals = useMonthTotals(/^\d{4}-\d{2}-\d{2}$/.test(form.date) ? monthOf(form.date) : null);

  const editing = request.mode === "edit";
  const entry = request.mode === "create" ? request.entry : null;
  const uncertain = new Set((entry?.uncertainFields ?? []).map((f) => UNCERTAIN[f]).filter(Boolean));
  const question = entry?.type === "unclear" ? entry.question : null;
  const notice = request.mode === "create" ? request.notice : undefined;
  const typed = request.mode === "create" ? request.typed : undefined;

  const isTxn = form.mode === "expense" || form.mode === "income";
  const isDebtOpen = form.mode === "lend" || form.mode === "borrow";
  const kindCats = isTxn ? categories.filter((c) => c.kind === form.mode) : [];
  const selectedCat = categories.find((c) => c.id === form.categoryId);

  const draftAmount = parseVndAmount(form.amount);
  const surplusMonth = /^\d{4}-\d{2}-\d{2}$/.test(form.date) ? monthOf(form.date) : null;
  const surplus =
    surplusMonth && totals && isTxn && draftAmount !== null
      ? surplusAfter({
          month: surplusMonth,
          totals,
          entry: { kind: form.mode as TxnKind, amount: draftAmount, date: form.date },
          previous: request.mode === "edit" ? { kind: request.txn.kind, amount: request.txn.amount, date: request.txn.date } : null,
        })
      : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const close = (result: SheetResult) => {
    dialogRef.current?.close();
    onClose(!result.saved && unsure ? { saved: false, unsure: true } : result);
  };
  // swiping down closes like Huỷ, but not while a save is in flight
  useSheetDrag(dialogRef, () => close({ saved: false }), () => !pending);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => {
      const next = { ...f, [key]: value };
      // switching between Chi and Thu keeps the category only if it fits the new kind
      if (key === "mode" && !categories.some((c) => c.id === f.categoryId && c.kind === value)) next.categoryId = "";
      return next;
    });
    setError(null);
  };

  function buildDraft(): { draft: EntryDraft } | { error: string } {
    const amount = parseVndAmount(form.amount);
    if (amount === null) return { error: "Nhập số tiền, ví dụ 35k hoặc 1tr2" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return { error: "Chọn ngày" };
    const note = form.note.trim();
    if (isTxn) {
      if (!form.categoryId) return { error: "Chọn danh mục" };
      const r = request.mode === "create" ? request : null;
      return {
        draft: {
          type: "transaction",
          kind: form.mode as TxnKind,
          categoryId: form.categoryId,
          amount,
          date: form.date,
          note,
          source: r?.source ?? "manual",
          ...(r?.receiptPath ? { receiptPath: r.receiptPath } : {}),
        },
      };
    }
    const person = form.person.trim();
    if (!person) return { error: "Nhập tên người" };
    if (isDebtOpen) {
      const ratePercent = parseRate(form.rate);
      if (ratePercent === null) return { error: "Lãi suất là số %/tháng, ví dụ 2 hoặc 1,5" };
      const direction = form.mode === "lend" ? "lent" : "borrowed";
      return { draft: { type: "debt_open", direction, person, principal: amount, ratePercent, date: form.date, note } };
    }
    const direction = form.mode === "repaid" ? "lent" : "borrowed";
    return { draft: { type: "debt_payment", direction, person, amount, date: form.date, note } };
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const built = buildDraft();
    if ("error" in built) {
      setError(built.error);
      return;
    }
    const { draft } = built;
    startTransition(async () => {
      if (request.mode === "edit") {
        if (draft.type !== "transaction") return;
        let res;
        try {
          res = await updateTransaction(request.txn.id, {
            kind: draft.kind,
            categoryId: draft.categoryId,
            amount: draft.amount,
            date: draft.date,
            note: draft.note,
          });
        } catch {
          // an update is safe to repeat
          return setError(NETWORK_ERROR);
        }
        if (!res.ok) return setError(res.error);
        return close({ saved: true, savedIds: [], message: "Đã lưu thay đổi" });
      }
      let res;
      try {
        res = await commitEntry(draft);
      } catch {
        setUnsure(true);
        return setError(SAVE_UNSURE);
      }
      if (!res.ok) return setError(res.error);
      close({
        saved: true,
        savedIds: res.savedIds,
        message: SAVED_MESSAGE[form.mode],
        receiptDropped: Boolean(request.receiptPath) && draft.type !== "transaction",
      });
    });
  }

  function remove() {
    if (request.mode !== "edit") return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    startTransition(async () => {
      let res;
      try {
        res = await deleteTransaction(request.txn.id);
      } catch {
        return setError(NETWORK_ERROR);
      }
      if (!res.ok) return setError(res.error);
      close({ saved: true, savedIds: [], message: "Đã xoá" });
    });
  }

  const fieldBox = (field: Field) =>
    `field-focus rounded-control border bg-field ${uncertain.has(field) ? "border-2 border-t-10k" : "border-line"}`;
  const label = (field: Field, text: string, htmlFor?: string) => (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="text-caption font-medium text-muted">
        {text}
      </label>
      {uncertain.has(field) && (
        <span className="inline-flex items-center gap-1 text-caption font-medium text-ink">
          <CircleAlert aria-hidden size={14} className="text-t-10k" />
          Kiểm tra lại
        </span>
      )}
    </div>
  );
  const input = "min-h-11 w-full rounded-control bg-transparent px-3 text-body text-ink placeholder:text-muted focus-visible:outline-none";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close({ saved: false });
      }}
      onClick={(e) => {
        // tap on the dimmed backdrop closes, like Huỷ
        if (e.target === dialogRef.current && !pending) close({ saved: false });
      }}
      className="sheet glass-strong fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-panel p-0 text-ink"
    >
      <form onSubmit={save} noValidate className="sheet-body px-5 pt-3">
        <div data-sheet-grip className="sheet-grip">
          <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted/40" />
          <h2 id={`${id}-title`} className="text-section font-semibold">
            {editing ? "Sửa khoản này" : "Xem lại rồi lưu"}
          </h2>
        </div>

        {(notice || question) && (
          <p className="mt-3 flex gap-2 rounded-control bg-tim-soft px-3 py-2.5 text-body text-ink">
            <Info aria-hidden size={18} className="mt-0.5 shrink-0 text-tim-text" />
            <span>{notice ?? question}</span>
          </p>
        )}

        <fieldset className="mt-4">
          <legend className="mb-1.5 flex w-full items-center justify-between text-caption font-medium text-muted">
            Loại
            {uncertain.has("type") && (
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                <CircleAlert aria-hidden size={14} className="text-t-10k" />
                Kiểm tra lại
              </span>
            )}
          </legend>
          <div className="flex flex-wrap gap-2">
            {(editing ? MODES.slice(0, 2) : MODES).map((m) => (
              <label key={m.value} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={m.value}
                  checked={form.mode === m.value}
                  onChange={() => set("mode", m.value)}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-field px-4 text-body font-medium text-ink peer-checked:border-transparent peer-checked:bg-tim-soft peer-checked:text-tim-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tim-text">
                  {m.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4">
          {label("amount", isDebtOpen ? "Số tiền gốc" : "Số tiền", `${id}-amount`)}
          <div className={`flex items-baseline pr-3 ${fieldBox("amount")}`}>
            <MoneyInput
              id={`${id}-amount`}
              placeholder="0"
              value={form.amount}
              onValueChange={(v) => set("amount", v)}
              onBlur={() => {
                const n = parseVndAmount(form.amount);
                if (n !== null) set("amount", amountText(n));
              }}
              className={`${input} min-h-14 text-screen font-semibold tabular-nums`}
            />
            <span aria-hidden className="text-section font-semibold text-muted">
              đ
            </span>
          </div>
        </div>

        {isTxn && (
          <div className="mt-4">
            {label("category", "Danh mục", `${id}-cat`)}
            <div className={`flex items-center gap-2 pl-2 ${fieldBox("category")}`}>
              {selectedCat ? (
                <CategoryIcon systemKey={selectedCat.systemKey} name={selectedCat.name} />
              ) : (
                <span aria-hidden className="size-10 shrink-0 rounded-tile bg-line/60" />
              )}
              <select
                id={`${id}-cat`}
                value={form.categoryId}
                onChange={(e) => set("categoryId", e.target.value)}
                className={`${input} min-h-12 font-medium`}
              >
                <option value="" disabled>
                  Chọn danh mục
                </option>
                {kindCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {!isTxn && (
          <div className="mt-4 flex gap-3">
            <div className="min-w-0 flex-1">
              {label("person", "Người", `${id}-person`)}
              <div className={fieldBox("person")}>
                <input
                  id={`${id}-person`}
                  autoComplete="off"
                  placeholder="Tên người"
                  value={form.person}
                  onChange={(e) => set("person", e.target.value)}
                  className={input}
                />
              </div>
            </div>
            {isDebtOpen && (
              <div className="w-32 shrink-0">
                {label("rate", "Lãi %/tháng", `${id}-rate`)}
                <div className={fieldBox("rate")}>
                  <input
                    id={`${id}-rate`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={form.rate}
                    onChange={(e) => set("rate", e.target.value)}
                    className={`${input} tabular-nums`}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* stacked: a phone's date text ("ngày 16 thg 12, 2026") does not fit beside the note */}
        <div className="mt-4 flex flex-col gap-4">
          <div>
            {label("date", "Ngày", `${id}-date`)}
            <div className={fieldBox("date")}>
              <input
                id={`${id}-date`}
                type="date"
                value={form.date}
                onChange={(e) => set("date", e.target.value)}
                className={`${input} tabular-nums`}
              />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            {label("note", "Ghi chú", `${id}-note`)}
            <div className={fieldBox("note")}>
              <input
                id={`${id}-note`}
                autoComplete="off"
                maxLength={300}
                value={form.note}
                onChange={(e) => set("note", e.target.value)}
                className={input}
              />
            </div>
          </div>
        </div>

        {surplus && surplusMonth && totals && (
          <div className="mt-4 text-caption text-muted" data-testid="month-surplus">
            <p>
              {totals.past ? `Tháng ${Number(surplusMonth.slice(5))}` : `Cuối tháng ${Number(surplusMonth.slice(5))} dự kiến`}{" "}
              {surplus.after < 0 ? "âm" : "còn dư"}{" "}
              <Money amount={surplus.after} kind={surplus.after < 0 ? "expense" : "neutral"} size="caption" className="text-ink" />
            </p>
            {surplus.pending > 0 && (
              <p>
                đã trừ <Money amount={surplus.pending} kind="neutral" size="caption" className="text-muted" /> khoản cố định chưa ghi
              </p>
            )}
            <p>
              hiện tại <Money amount={surplus.before} kind={surplus.before < 0 ? "expense" : "neutral"} size="caption" className="text-muted" />
            </p>
          </div>
        )}

        {typed && <p className="mt-3 text-body italic text-muted">bạn gõ: {typed}</p>}

        {request.mode === "edit" && request.txn.hasReceipt && <ReceiptPreview txnId={request.txn.id} />}

        <p role="alert" className={`mt-3 min-h-[1.375rem] rounded-control text-body font-medium text-ra-warn ${error ? "bg-card px-3" : ""}`}>
          {error}
        </p>

        <div className="mt-2 flex items-center gap-3">
          {editing && (
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className="inline-flex min-h-11 items-center rounded-control bg-card px-3 text-body font-semibold text-ra-warn hover:bg-ra-warn/10 disabled:opacity-60"
            >
              {confirmDelete ? "Bấm lần nữa để xoá" : "Xoá"}
            </button>
          )}
          <Button variant="secondary" onClick={() => close({ saved: false })} disabled={pending} className={editing ? "ml-auto" : ""}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending} className={editing ? "" : "flex-1"}>
            {pending ? "Đang lưu…" : "Lưu"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Saved totals of `month`, fetched lazily once per month while the card is open (a new card
 * refetches, so a save is never stale). null until loaded or if the read fails: the surplus
 * line then stays hidden, with no spinner.
 */
function useMonthTotals(month: string | null): MonthTotals | null {
  const cache = useRef(new Map<string, MonthTotals>());
  const [, bump] = useState(0);
  useEffect(() => {
    if (!month || cache.current.has(month)) return;
    let live = true;
    Promise.resolve(monthTotals(month))
      .then((res) => {
        if (!res.ok) return;
        cache.current.set(month, { income: res.income, expense: res.expense, pending: res.pending, past: res.past });
        if (live) bump((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [month]);
  return month ? (cache.current.get(month) ?? null) : null;
}

/** Thumbnail of the saved receipt photo, linking to the full image (signed URL, a few minutes). */
function ReceiptPreview({ txnId }: { txnId: string }) {
  const [state, setState] = useState<{ url: string } | "loading" | "failed">("loading");
  useEffect(() => {
    let live = true;
    receiptUrl(txnId)
      .then((res) => live && setState(res.ok ? { url: res.url } : "failed"))
      .catch(() => live && setState("failed"));
    return () => {
      live = false;
    };
  }, [txnId]);

  if (state === "failed") return <p className="mt-4 text-body text-muted">Chưa tải được ảnh hoá đơn</p>;
  return (
    <div className="mt-4">
      {state === "loading" ? (
        <div className="flex items-center gap-3">
          <span aria-hidden className="size-16 shrink-0 animate-pulse rounded-control bg-giay motion-reduce:animate-none" />
          <span className="text-body text-muted">Đang tải ảnh hoá đơn…</span>
        </div>
      ) : (
        <a
          href={state.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-3 rounded-control pr-3 text-body font-semibold text-tim-text hover:bg-tim-soft"
        >
          {/* a signed, expiring storage URL: next/image would cache it under its own key */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={state.url} alt="" className="size-16 shrink-0 rounded-control border border-line object-cover object-top" />
          <ReceiptText aria-hidden size={18} />
          Xem hoá đơn
        </a>
      )}
    </div>
  );
}
