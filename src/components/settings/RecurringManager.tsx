"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Button from "@/components/ui/Button";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";
import Sheet from "@/components/ui/Sheet";
import { deleteRecurring, saveRecurring, setRecurringActive } from "@/app/(app)/cai-dat/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";
import MoneyInput from "@/components/ui/MoneyInput";
import type { SettingsCategory } from "./CategoryManager";
import { ErrorLine, Field, inputCls, useSettingsAction } from "./shared";

export type SettingsRecurring = {
  id: string;
  kind: "expense" | "income";
  categoryId: string;
  amount: number;
  dayOfMonth: number;
  note: string;
  active: boolean;
};

export default function RecurringManager({ items, categories }: { items: SettingsRecurring[]; categories: SettingsCategory[] }) {
  const [editing, setEditing] = useState<SettingsRecurring | "new" | null>(null);
  const byId = new Map(categories.map((c) => [c.id, c]));

  return (
    <div>
      <ul className="mx-6 border-t border-rule">
        {items.length === 0 && (
          <li className="border-b border-rule py-4 text-body italic text-muted">
            Chưa có khoản nào. Thêm tiền nhà, lương hay tiền điện để được nhắc ghi mỗi tháng.
          </li>
        )}
        {items.map((i) => {
          const cat = byId.get(i.categoryId);
          const catName = cat?.name ?? "Khác";
          return (
            <li key={i.id} className="flex items-center border-b border-rule">
              <button
                type="button"
                onClick={() => setEditing(i)}
                className={`flex min-h-16 min-w-0 flex-1 items-center gap-3.5 py-2 pr-2 text-left hover:bg-accent-wash/50 focus-visible:-outline-offset-2 ${i.active ? "" : "opacity-55"}`}
              >
                <CategoryIcon id={cat?.id} systemKey={cat?.systemKey ?? null} icon={cat?.icon} name={catName} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-row">{i.note || catName}</span>
                  <span className="label block">
                    {i.active ? `Ngày ${i.dayOfMonth} hằng tháng` : "Đang tạm dừng"}
                  </span>
                </span>
                <Money amount={i.amount} kind={i.kind} />
              </button>
              <ActiveSwitch item={i} label={i.note || catName} />
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="flex min-h-14 w-full items-center gap-3.5 py-2 text-left font-mono text-[0.8125rem] font-medium text-accent-text hover:underline focus-visible:-outline-offset-2"
          >
            <Plus aria-hidden size={18} strokeWidth={1.25} className="shrink-0" />
            Thêm khoản cố định
          </button>
        </li>
      </ul>
      {editing && (
        <RecurringSheet item={editing === "new" ? null : editing} categories={categories} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function ActiveSwitch({ item, label }: { item: SettingsRecurring; label: string }) {
  const router = useRouter();
  const [on, setOn] = useState(item.active);
  const { error, pending, run } = useSettingsAction(() => router.refresh());
  return (
    <span className="relative flex shrink-0 flex-col items-end">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`Nhắc ghi ${label} mỗi tháng`}
        disabled={pending}
        onClick={() => {
          const next = !on;
          setOn(next);
          run(async () => {
            const res = await setRecurringActive(item.id, next);
            if (!res.ok) setOn(!next);
            return res;
          });
        }}
        className="flex min-h-11 min-w-11 items-center justify-end disabled:opacity-60"
      >
        <span aria-hidden className={`flex h-5 w-9 items-center rounded-tag border p-0.5 transition-colors ${on ? "border-accent bg-accent" : "border-rule-strong"}`}>
          <span className={`size-3.5 rounded-[1px] transition-transform ${on ? "translate-x-4 bg-on-accent" : "bg-rule-strong"}`} />
        </span>
      </button>
      {error && (
        <span role="alert" className="absolute right-0 top-full z-10 w-44 border border-accent bg-raised p-2 text-caption text-accent-text">
          {error}
        </span>
      )}
    </span>
  );
}

function RecurringSheet({
  item,
  categories,
  onClose,
}: {
  item: SettingsRecurring | null;
  categories: SettingsCategory[];
  onClose: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [kind, setKind] = useState<SettingsRecurring["kind"]>(item?.kind ?? "expense");
  const firstOf = (k: SettingsRecurring["kind"]) => categories.find((c) => c.kind === k)?.id ?? "";
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? firstOf("expense"));
  const [amount, setAmount] = useState(item ? formatVnd(item.amount).replace("đ", "") : "");
  const [day, setDay] = useState(item ? String(item.dayOfMonth) : "");
  const [note, setNote] = useState(item?.note ?? "");
  const [armed, setArmed] = useState(false);
  const finish = () => {
    onClose();
    router.refresh();
  };
  const save = useSettingsAction(finish);
  const del = useSettingsAction(finish);
  const pending = save.pending || del.pending;
  const clear = () => {
    save.setError(null);
    del.setError(null);
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    clear();
    const n = parseVndAmount(amount);
    if (n === null) return save.setError("Nhập số tiền, ví dụ 3tr5 hoặc 200k");
    const d = Number(day);
    if (!Number.isInteger(d) || d < 1 || d > 31) return save.setError("Ngày trong tháng phải từ 1 đến 31");
    if (!categoryId) return save.setError("Chọn danh mục");
    save.run(() => saveRecurring({ id: item?.id ?? null, kind, categoryId, amount, dayOfMonth: d, note }));
  }

  const options = categories.filter((c) => c.kind === kind);
  return (
    <Sheet title={item ? "Sửa khoản cố định" : "Thêm khoản cố định"} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <div role="group" aria-label="Loại" className="mt-4 grid grid-cols-2">
          {(["expense", "income"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k);
                setCategoryId(firstOf(k));
                clear();
              }}
              className={`min-h-11 border border-rule-strong font-mono text-[0.8125rem] font-medium first:rounded-l-tag last:rounded-r-tag [&+&]:border-l-0 ${
                kind === k ? "bg-ink text-paper" : "text-muted"
              }`}
            >
              {k === "expense" ? "Khoản chi" : "Khoản thu"}
            </button>
          ))}
        </div>
        <Field label="Ghi chú" htmlFor={`${id}-n`}>
          <input id={`${id}-n`} maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ Tiền nhà" className={inputCls} />
        </Field>
        <Field label="Danh mục" htmlFor={`${id}-c`}>
          <select id={`${id}-c`} value={categoryId} onChange={(e) => { setCategoryId(e.target.value); clear(); }} className={inputCls}>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-[1fr_8.5rem] gap-4">
          <Field label="Số tiền" htmlFor={`${id}-a`}>
            <MoneyInput id={`${id}-a`} placeholder="Ví dụ 3tr5" value={amount} onValueChange={(v) => { setAmount(v); clear(); }} className={`${inputCls} num`} />
          </Field>
          <Field label="Ngày trong tháng" htmlFor={`${id}-d`}>
            <input id={`${id}-d`} inputMode="numeric" autoComplete="off" placeholder="1–31" value={day} onChange={(e) => { setDay(e.target.value.replace(/\D/g, "").slice(0, 2)); clear(); }} className={`${inputCls} num`} />
          </Field>
        </div>
        <p className="mt-1 text-caption italic text-muted">Tháng nào ít ngày hơn thì nhắc vào ngày cuối tháng.</p>
        <ErrorLine error={save.error ?? del.error} />
        <div className="mt-2 flex gap-3">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending} className="flex-1">
            {save.pending ? "Đang lưu…" : item ? "Lưu" : "Thêm"}
          </Button>
        </div>
        {item && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              clear();
              if (!armed) return setArmed(true);
              del.run(async () => {
                const res = await deleteRecurring(item.id);
                if (!res.ok) setArmed(false);
                return res;
              });
            }}
            className="press mt-3 min-h-12 w-full rounded-tag border border-accent font-mono text-[0.875rem] font-medium text-accent-text hover:bg-accent-wash disabled:opacity-60"
          >
            {del.pending ? "Đang xoá…" : armed ? "Bấm lần nữa để xoá khoản này" : "Xoá khoản cố định"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
