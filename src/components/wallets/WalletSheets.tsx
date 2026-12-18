"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import MoneyInput from "@/components/ui/MoneyInput";
import Sheet from "@/components/ui/Sheet";
import { addMove, createWallet, deleteMove, deleteWallet, updateMove, updateWallet } from "@/app/(app)/vi/actions";
import { ErrorLine, Field, inputCls, useSettingsAction } from "@/components/settings/shared";
import { formatVnd, parseVndAmount } from "@/lib/money";
import type { MoveDirection, WalletKind } from "@/lib/wallets";
import type { MoveRow, WalletView } from "./types";

const AMOUNT_HINT = "Nhập số tiền, ví dụ 12tr hoặc 12.400.000";
const plain = (n: number) => formatVnd(n).slice(0, -1);

/** "0" is a fine opening balance; anything else goes through the usual amount grammar. */
function parseOpening(text: string): number | null {
  const t = text.trim();
  return t === "0" ? 0 : parseVndAmount(t);
}

function Footer({ pending, cancel, submit }: { pending: boolean; cancel: { label: string; onClick: () => void }; submit: string }) {
  return (
    <div className="mt-2 flex gap-3">
      <Button variant="secondary" onClick={cancel.onClick} disabled={pending}>
        {cancel.label}
      </Button>
      <Button type="submit" disabled={pending} className="flex-1">
        {pending ? "Đang lưu…" : submit}
      </Button>
    </div>
  );
}

const dangerCls =
  "press mt-3 min-h-12 w-full rounded-tag border border-accent font-mono text-[0.875rem] font-medium text-accent-text hover:bg-accent-wash disabled:opacity-60";

// ---------------------------------------------------------------- wallet: create / edit

/**
 * Create the account or a savings wallet (name, the balance it opens with, the day it starts), or edit one.
 * `onSkip` is the "Để sau" of the first-run flow, offered in place of Huỷ after the account is made.
 */
export function WalletSheet({
  kind,
  wallet,
  today,
  onClose,
  onSaved,
  onSkip,
}: {
  kind: WalletKind;
  wallet?: WalletView;
  today: string;
  onClose: () => void;
  onSaved: (kind: WalletKind) => void;
  onSkip?: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const account = kind === "account";
  const [name, setName] = useState(wallet?.name ?? (account ? "Tài khoản" : ""));
  const [opening, setOpening] = useState(wallet ? plain(wallet.openingBalance) : "");
  const [date, setDate] = useState(wallet?.openedOn ?? today);
  const [goal, setGoal] = useState(wallet?.goalAmount ? plain(wallet.goalAmount) : "");
  const [goalDate, setGoalDate] = useState(wallet?.goalDate ?? "");
  const [armed, setArmed] = useState(false);
  const finish = () => {
    router.refresh();
    onSaved(kind);
  };
  const save = useSettingsAction(finish);
  const del = useSettingsAction(() => {
    router.refresh();
    onClose();
  });
  const pending = save.pending || del.pending;
  const clear = () => {
    save.setError(null);
    del.setError(null);
    setArmed(false);
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    del.setError(null);
    const n = parseOpening(opening);
    if (!name.trim()) return save.setError("Nhập tên ví");
    if (n === null) return save.setError(AMOUNT_HINT);
    if (!date) return save.setError("Chọn ngày");
    const goalAmount = goal.trim() === "" ? null : parseVndAmount(goal);
    if (goal.trim() !== "" && goalAmount === null) return save.setError("Mục tiêu: nhập số tiền, ví dụ 30tr");
    if (goalDate && goalAmount === null) return save.setError("Có hạn thì nhập cả số tiền mục tiêu");
    const input = { name: name.trim(), openingBalance: n, openedOn: date, ...(account ? {} : { goalAmount, goalDate: goalDate || null }) };
    save.run(() => (wallet ? updateWallet(wallet.id, input) : createWallet(kind, input)));
  }

  const title = wallet ? (account ? "Sửa tài khoản" : "Sửa ví tiết kiệm") : account ? "Tạo ví: tài khoản" : "Thêm ví tiết kiệm";
  return (
    <Sheet title={title} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        {!account && (
          <Field label="Tên ví" htmlFor={`${id}-n`}>
            <input
              id={`${id}-n`}
              maxLength={40}
              autoComplete="off"
              placeholder="Ví dụ Tiết kiệm"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clear();
              }}
              className={inputCls}
            />
          </Field>
        )}
        <Field
          label={account ? "Số dư tài khoản lúc này" : "Số dư lúc tạo ví"}
          htmlFor={`${id}-a`}
          hint={account ? "Tiền bạn đang có để chi tiêu. Từ ngày bên dưới, thu chi trong sổ được cộng trừ vào đây." : "Số tiền đang có trong ví tiết kiệm này."}
        >
          <MoneyInput
            id={`${id}-a`}
            autoFocus={!wallet}
            placeholder="0"
            value={opening}
            onValueChange={(v) => {
              setOpening(v);
              clear();
            }}
            className={`${inputCls} num`}
          />
        </Field>
        <Field label="Tính từ ngày" htmlFor={`${id}-d`}>
          <input
            id={`${id}-d`}
            type="date"
            max={today}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              clear();
            }}
            className={inputCls}
          />
        </Field>
        {!account && (
          <>
            <Field label="Mục tiêu (tuỳ chọn)" htmlFor={`${id}-g`} hint="Ví dụ 30tr để mua xe. Để trống nếu không cần.">
              <MoneyInput id={`${id}-g`} placeholder="Không có" value={goal} onValueChange={(v) => { setGoal(v); clear(); }} className={`${inputCls} num`} />
            </Field>
            <Field label="Hạn (tuỳ chọn)" htmlFor={`${id}-gd`}>
              <input id={`${id}-gd`} type="date" min={today} value={goalDate} onChange={(e) => { setGoalDate(e.target.value); clear(); }} className={inputCls} />
            </Field>
          </>
        )}
        <ErrorLine error={save.error ?? del.error} />
        <Footer pending={save.pending} cancel={onSkip ? { label: "Để sau", onClick: onSkip } : { label: "Huỷ", onClick: onClose }} submit="Lưu" />
        {wallet && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              save.setError(null);
              if (!armed) return setArmed(true);
              del.run(async () => {
                const res = await deleteWallet(wallet.id);
                if (!res.ok) setArmed(false);
                return res;
              });
            }}
            className={dangerCls}
          >
            {del.pending ? "Đang xoá…" : armed ? "Bấm lần nữa để xoá ví này" : "Xoá ví"}
          </button>
        )}
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------- move: deposit / withdraw

const DIRECTIONS: { value: MoveDirection; label: string }[] = [
  { value: "deposit", label: "Gửi vào" },
  { value: "withdraw", label: "Rút ra" },
];

/**
 * Gửi vào (account → savings) or Rút từ (savings → account): wallet, amount, date, note.
 * With `move` it edits or deletes that move instead.
 */
export function MoveSheet({
  wallets,
  direction: initial,
  move,
  today,
  onClose,
}: {
  wallets: WalletView[];
  direction?: MoveDirection;
  move?: MoveRow;
  today: string;
  onClose: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [direction, setDirection] = useState<MoveDirection>(move?.direction ?? initial ?? "deposit");
  const [walletId, setWalletId] = useState(move?.walletId ?? wallets[0]?.id ?? "");
  const [amount, setAmount] = useState(move ? plain(move.amount) : "");
  const [date, setDate] = useState(move?.occurredOn ?? today);
  const [note, setNote] = useState(move?.note ?? "");
  const [armed, setArmed] = useState(false);
  const finish = () => {
    router.refresh();
    onClose();
  };
  const save = useSettingsAction(finish);
  const del = useSettingsAction(finish);
  const pending = save.pending || del.pending;
  const wallet = wallets.find((w) => w.id === walletId);
  const clear = () => {
    save.setError(null);
    del.setError(null);
    setArmed(false);
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    del.setError(null);
    const n = parseVndAmount(amount);
    if (!wallet) return save.setError("Chọn ví tiết kiệm");
    if (n === null) return save.setError("Nhập số tiền, ví dụ 5tr hoặc 5.000.000");
    if (!date) return save.setError("Chọn ngày");
    const input = { direction, amount: n, date, note: note.trim() };
    save.run(() => (move ? updateMove(move.id, input) : addMove(wallet.id, input)));
  }

  return (
    <Sheet title={move ? "Sửa khoản này" : direction === "deposit" ? "Gửi vào tiết kiệm" : "Rút từ tiết kiệm"} onClose={onClose} canDismiss={() => !pending}>
      <form onSubmit={submit} noValidate>
        <div role="group" aria-label="Gửi hay rút" className="mt-4 grid grid-cols-2">
          {DIRECTIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              aria-pressed={direction === d.value}
              onClick={() => {
                setDirection(d.value);
                clear();
              }}
              className={`min-h-11 border border-rule-strong font-mono text-[0.8125rem] font-medium first:rounded-l-tag last:rounded-r-tag [&+&]:border-l-0 ${
                direction === d.value ? "bg-ink text-paper" : "text-muted"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {move ? (
          <p className="mt-4 text-body italic text-muted">Ví {move.walletName}</p>
        ) : wallets.length > 1 ? (
          <Field label="Ví tiết kiệm" htmlFor={`${id}-w`}>
            <select
              id={`${id}-w`}
              value={walletId}
              onChange={(e) => {
                setWalletId(e.target.value);
                clear();
              }}
              className={inputCls}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="mt-4 text-body italic text-muted">Ví {wallets[0]?.name}</p>
        )}
        <Field label="Số tiền" htmlFor={`${id}-a`} hint={wallet && !move ? `Ví đang có ${formatVnd(wallet.balance)}` : undefined}>
          <MoneyInput
            id={`${id}-a`}
            autoFocus={!move}
            placeholder="Ví dụ 5tr"
            value={amount}
            onValueChange={(v) => {
              setAmount(v);
              clear();
            }}
            className={`${inputCls} num`}
          />
        </Field>
        <Field label="Ngày" htmlFor={`${id}-d`}>
          <input
            id={`${id}-d`}
            type="date"
            min={wallet?.openedOn}
            max={today}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              clear();
            }}
            className={inputCls}
          />
        </Field>
        <Field label="Ghi chú" htmlFor={`${id}-t`}>
          <input
            id={`${id}-t`}
            maxLength={300}
            autoComplete="off"
            placeholder="Ví dụ Rút ruột công trình"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              clear();
            }}
            className={inputCls}
          />
        </Field>
        <ErrorLine error={save.error ?? del.error} />
        <Footer pending={save.pending} cancel={{ label: "Huỷ", onClick: onClose }} submit="Lưu" />
        {move && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              save.setError(null);
              if (!armed) return setArmed(true);
              del.run(async () => {
                const res = await deleteMove(move.id);
                if (!res.ok) setArmed(false);
                return res;
              });
            }}
            className={dangerCls}
          >
            {del.pending ? "Đang xoá…" : armed ? "Bấm lần nữa để xoá khoản này" : "Xoá khoản này"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
