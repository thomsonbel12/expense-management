"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Eye, EyeOff, PiggyBank } from "lucide-react";
import { fullDong, HIDE_BALANCE_COOKIE } from "@/lib/wallets";

const MASK = "••••••";

/**
 * One ruled row under the Trang chính hero that opens Ví: the account and savings balances side by side
 * in full, with an eye button to hide them, or, before any wallet exists, an invitation to add a savings wallet.
 * The eye sits on top of the row link rather than inside it (a button may not live inside a link).
 */
export default function WalletRow({
  account,
  savings,
  upcoming = null,
  initialHidden = false,
}: {
  account: number | null;
  savings: number | null;
  /** "Sắp trừ …" of the cards, shown under the account while balances are visible */
  upcoming?: string | null;
  initialHidden?: boolean;
}) {
  const [hidden, setHidden] = useState(initialHidden);
  const empty = account === null && savings === null;
  const shown = (n: number) => (hidden ? MASK : fullDong(n));

  function toggle() {
    const next = !hidden;
    setHidden(next);
    document.cookie = next
      ? `${HIDE_BALANCE_COOKIE}=1; path=/; max-age=31536000; samesite=lax`
      : `${HIDE_BALANCE_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }

  const label = empty
    ? "Thêm ví tiết kiệm"
    : hidden
      ? "Ví: số dư đang ẩn"
      : `Ví: ${account !== null ? `tài khoản ${fullDong(account)}` : ""}${account !== null && savings !== null ? ", " : ""}${savings !== null ? `tiết kiệm ${fullDong(savings)}` : ""}`;

  return (
    <div className="relative mx-6 border-b border-rule">
      <Link
        href="/vi"
        data-testid="wallet-row"
        aria-label={label}
        className="press-soft flex min-h-14 items-center gap-3 py-3 hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
      >
        {empty ? (
          <>
            <PiggyBank aria-hidden size={20} strokeWidth={1.25} className="shrink-0 text-muted" />
            <span className="flex-1 text-row text-ink">Thêm ví tiết kiệm</span>
          </>
        ) : (
          // one line per balance (label left, figure right) so a full figure like 132.000.000đ always fits;
          // mr-11 keeps the figures clear of the eye button that sits over this end of the row
          <span className="mr-11 flex min-w-0 flex-1 flex-col gap-1">
            {account !== null && (
              <span className="flex items-baseline justify-between gap-3">
                <span className="label">Tài khoản</span>
                <span className={`num text-[1.0625rem] ${account < 0 && !hidden ? "text-accent-text" : "text-ink"}`}>{shown(account)}</span>
              </span>
            )}
            {account !== null && upcoming && !hidden && <span className="text-right text-caption italic text-accent-text">{upcoming}</span>}
            {savings !== null && (
              <span className="flex items-baseline justify-between gap-3">
                <span className="label">Tiết kiệm</span>
                <span className="num text-[1.0625rem] text-ink">{shown(savings)}</span>
              </span>
            )}
          </span>
        )}
        <ChevronRight aria-hidden size={18} strokeWidth={1.25} className="shrink-0 text-muted" />
      </Link>
      {!empty && (
        <button
          type="button"
          onClick={toggle}
          aria-pressed={hidden}
          aria-label={hidden ? "Hiện số dư" : "Ẩn số dư"}
          data-testid="wallet-eye"
          className="press-soft absolute right-[1.875rem] top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          {hidden ? <EyeOff aria-hidden size={18} strokeWidth={1.25} /> : <Eye aria-hidden size={18} strokeWidth={1.25} />}
        </button>
      )}
    </div>
  );
}
