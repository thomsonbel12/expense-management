import Link from "next/link";
import { ChevronRight, PiggyBank } from "lucide-react";
import { shortDong } from "@/lib/wallets";

/**
 * One ruled row under the Trang chính hero that opens Ví: the account and savings balances side by side,
 * or, before any wallet exists, an invitation to add a savings wallet.
 */
export default function WalletRow({ account, savings }: { account: number | null; savings: number | null }) {
  const empty = account === null && savings === null;
  return (
    <Link
      href="/vi"
      data-testid="wallet-row"
      aria-label={empty ? "Thêm ví tiết kiệm" : `Ví: ${account !== null ? `tài khoản ${shortDong(account)}` : ""}${account !== null && savings !== null ? ", " : ""}${savings !== null ? `tiết kiệm ${shortDong(savings)}` : ""}`}
      className="press-soft mx-6 flex min-h-14 items-center gap-4 border-b border-rule py-2 hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
    >
      {empty ? (
        <>
          <PiggyBank aria-hidden size={20} strokeWidth={1.25} className="shrink-0 text-muted" />
          <span className="flex-1 text-row text-ink">Thêm ví tiết kiệm</span>
        </>
      ) : (
        <span className="flex flex-1 gap-6">
          {account !== null && (
            <span className="min-w-0">
              <span className="label block">Tài khoản</span>
              <span className={`num block text-[1.0625rem] ${account < 0 ? "text-accent-text" : "text-ink"}`}>{shortDong(account)}</span>
            </span>
          )}
          {savings !== null && (
            <span className="min-w-0">
              <span className="label block">Tiết kiệm</span>
              <span className="num block text-[1.0625rem] text-ink">{shortDong(savings)}</span>
            </span>
          )}
        </span>
      )}
      <ChevronRight aria-hidden size={18} strokeWidth={1.25} className="shrink-0 text-muted" />
    </Link>
  );
}
