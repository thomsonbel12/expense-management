"use client";

import { useState } from "react";
import { Pencil, Plus, RefreshCw } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Money from "@/components/ui/Money";
import { goalProgress, rateText, shortDong, viDate, type MoveDirection, type WalletKind } from "@/lib/wallets";
import type { WalletView } from "./types";
import { BalanceSheet, MoveSheet, WalletSheet } from "./WalletSheets";

type Open =
  | { type: "wallet"; kind: WalletKind; wallet?: WalletView; flow?: boolean }
  | { type: "move"; direction: MoveDirection }
  | { type: "balance"; wallet: WalletView }
  | null;

const linkBtn =
  "flex min-h-14 w-full items-center gap-3.5 py-2 text-left font-mono text-[0.8125rem] font-medium text-accent-text hover:underline focus-visible:-outline-offset-2";

/** The wallets of /vi: the account, each savings wallet, the Gửi / Rút buttons and every sheet they open. */
export default function WalletBlocks({
  account,
  savings,
  today,
  upcoming = null,
}: {
  account: WalletView | null;
  savings: WalletView[];
  today: string;
  /** "Đang nợ …" of the cards */
  upcoming?: string | null;
}) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const empty = !account && savings.length === 0;

  return (
    <div>
      {empty ? (
        <>
          <EmptyState
            title="Chưa có ví nào"
            art={
              <svg aria-hidden viewBox="0 0 128 96" className="text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 30h88v52H14z" />
                <path d="M14 30 78 14l8 16" />
                <path d="M84 52h18v14H84z" />
                <path d="M92 59h.01" className="text-accent-text" stroke="currentColor" />
              </svg>
            }
          >
            Ghi số dư tài khoản và tiền tiết kiệm, rồi theo dõi mỗi tháng gửi vào và rút ra bao nhiêu.
          </EmptyState>
          <div className="mx-6">
            <Button fullWidth onClick={() => setOpen({ type: "wallet", kind: "account", flow: true })}>
              Tạo ví
            </Button>
          </div>
        </>
      ) : (
        <>
          {account && <Block wallet={account} label="Tài khoản" onEdit={() => setOpen({ type: "wallet", kind: "account", wallet: account })} upcoming={upcoming} note="Mua bằng thẻ trừ vào Tài khoản khi bạn trả thẻ; khoản nợ chỉ tính khi bật Tiền đi qua tài khoản." />}
          {savings.map((w) => (
            <Block key={w.id} wallet={w} label={w.name} today={today} onEdit={() => setOpen({ type: "wallet", kind: "savings", wallet: w })} onBalance={() => setOpen({ type: "balance", wallet: w })} />
          ))}

          <div className="mx-6 mt-6">
            {savings.length > 0 && (
              <div className="space-y-3">
                <Button fullWidth onClick={() => setOpen({ type: "move", direction: "deposit" })}>
                  Gửi vào tiết kiệm
                </Button>
                <Button variant="secondary" fullWidth onClick={() => setOpen({ type: "move", direction: "withdraw" })}>
                  Rút từ tiết kiệm
                </Button>
              </div>
            )}
            <ul className="mt-2">
              {!account && (
                <li>
                  <button type="button" onClick={() => setOpen({ type: "wallet", kind: "account" })} className={linkBtn}>
                    <Plus aria-hidden size={18} strokeWidth={1.25} className="shrink-0" />
                    Thêm số dư tài khoản
                  </button>
                </li>
              )}
              <li>
                <button type="button" onClick={() => setOpen({ type: "wallet", kind: "savings" })} className={linkBtn}>
                  <Plus aria-hidden size={18} strokeWidth={1.25} className="shrink-0" />
                  Thêm ví tiết kiệm
                </button>
              </li>
            </ul>
          </div>
        </>
      )}

      {open?.type === "wallet" && (
        <WalletSheet
          key={open.wallet?.id ?? open.kind}
          kind={open.kind}
          wallet={open.wallet}
          today={today}
          onClose={close}
          // first run: the account is made, then offer a savings wallet (skippable)
          onSaved={(kind) => (open.flow && kind === "account" ? setOpen({ type: "wallet", kind: "savings", flow: false, wallet: undefined }) : close())}
          onSkip={open.flow === false ? close : undefined}
        />
      )}
      {open?.type === "balance" && <BalanceSheet wallet={open.wallet} onClose={close} />}
      {open?.type === "move" && savings.length > 0 && <MoveSheet wallets={savings} direction={open.direction} today={today} onClose={close} />}
    </div>
  );
}

function Block({
  wallet,
  label,
  note,
  upcoming,
  today,
  onEdit,
  onBalance,
}: {
  wallet: WalletView;
  label: string;
  note?: string;
  upcoming?: string | null;
  today?: string;
  onEdit: () => void;
  onBalance?: () => void;
}) {
  const goal = wallet.goalAmount && today ? goalProgress(wallet.balance, wallet.goalAmount, wallet.goalDate ?? null, today) : null;
  return (
    <section aria-label={label} className="mx-6 border-b border-rule pb-5 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="label min-w-0 truncate">{label}</h2>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Sửa ${label}`}
          className="-mr-3 -my-2 grid size-11 shrink-0 place-items-center text-muted hover:text-ink focus-visible:-outline-offset-2"
        >
          <Pencil aria-hidden size={15} strokeWidth={1.25} />
        </button>
      </div>
      <p className="mt-0.5" data-testid={`balance-${wallet.kind}`}>
        <Money amount={wallet.balance} kind={wallet.balance < 0 ? "loss" : "neutral"} size="stat" />
      </p>
      {upcoming && <p className="mt-1 text-caption italic text-accent-text">{upcoming}</p>}
      {goal && (
        <div className="mt-3" data-testid={`goal-${wallet.id}`}>
          <div className="flex items-baseline justify-between gap-3 text-body">
            <span className="text-ink">Mục tiêu {shortDong(wallet.goalAmount!)}</span>
            <span className="num text-label text-muted">{goal.percent}%</span>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-rule">
            <div className="h-full bg-gain" style={{ width: `${goal.percent}%` }} />
          </div>
          <p className="mt-1.5 text-caption italic text-muted">
            {goal.left === 0
              ? "Đã đạt mục tiêu"
              : goal.late
                ? `Còn thiếu ${shortDong(goal.left)}, đã quá hạn ${viDate(wallet.goalDate!)}`
                : goal.perMonth !== null
                  ? `Còn thiếu ${shortDong(goal.left)}, cần để dành ${shortDong(goal.perMonth)}/tháng đến ${wallet.goalDate!.slice(5, 7)}/${wallet.goalDate!.slice(0, 4)}`
                  : `Còn thiếu ${shortDong(goal.left)}`}
          </p>
        </div>
      )}
      <p className="mt-1 text-caption italic text-muted">
        Bắt đầu {shortDong(wallet.openingBalance)} từ {viDate(wallet.openedOn)}
      </p>
      {note && <p className="text-caption italic text-muted">{note}</p>}
      {wallet.rateBp && <p className="text-caption italic text-muted">Lãi {rateText(wallet.rateBp)}, tự cộng mỗi ngày</p>}
      {onBalance && (
        <button type="button" onClick={onBalance} className={`${linkBtn} min-h-11`}>
          <RefreshCw aria-hidden size={16} strokeWidth={1.25} className="shrink-0" />
          Cập nhật số dư
        </button>
      )}
    </section>
  );
}
