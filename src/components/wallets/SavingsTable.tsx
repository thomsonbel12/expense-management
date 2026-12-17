import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Money from "@/components/ui/Money";
import { stepClass } from "@/components/MonthStrip";
import type { SavingsYearMonth } from "@/lib/wallets";

function href(year: number, wallet: string | null) {
  const q = new URLSearchParams({ y: String(year) });
  if (wallet) q.set("w", wallet);
  return `/vi?${q}`;
}

function Cell({ amount }: { amount: number }) {
  if (amount === 0) {
    return (
      <span className="num text-figure text-muted">
        <span aria-hidden>—</span>
        <span className="sr-only">0đ</span>
      </span>
    );
  }
  return <Money amount={amount} kind="neutral" short />;
}

function Net({ amount }: { amount: number }) {
  return amount === 0 ? <Cell amount={0} /> : <Money amount={amount} kind={amount < 0 ? "loss" : "income"} short />;
}

/**
 * Month by month: Gửi vào, Rút ra and Tiết kiệm ròng (gửi − rút), a ruled table of mono figures with the
 * year's totals under a double rule. The year steps are plain links like the Năm view's; with several
 * savings wallets a row of underlined tabs picks one or all of them.
 */
export default function SavingsTable({
  year,
  months,
  totals,
  current,
  wallets,
  walletId,
}: {
  year: number;
  months: SavingsYearMonth[];
  totals: { deposited: number; withdrawn: number; net: number };
  /** today's YYYY-MM */
  current: string;
  wallets: { id: string; name: string }[];
  /** the chosen wallet, null for all */
  walletId: string | null;
}) {
  const tab = (on: boolean) =>
    `flex min-h-11 items-center border-b-2 -mb-px font-mono text-[0.8125rem] focus-visible:-outline-offset-2 ${on ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`;
  return (
    <section aria-labelledby="table-h" className="px-6 pt-8" data-testid="savings-table">
      <div className="flex items-center justify-between gap-2">
        <h2 id="table-h" className="text-section">
          Theo tháng, năm {year}
        </h2>
        <nav aria-label="Chuyển năm" className="-mr-3 flex">
          <Link href={href(year - 1, walletId)} aria-label="Năm trước" className={stepClass}>
            <ChevronLeft aria-hidden size={20} strokeWidth={1.25} />
          </Link>
          <Link href={href(year + 1, walletId)} aria-label="Năm sau" className={stepClass}>
            <ChevronRight aria-hidden size={20} strokeWidth={1.25} />
          </Link>
        </nav>
      </div>

      {wallets.length > 1 && (
        <nav aria-label="Chọn ví" className="mt-2 flex gap-6 overflow-x-auto border-b border-rule">
          <Link href={href(year, null)} aria-current={walletId === null ? "page" : undefined} className={tab(walletId === null)}>
            Tất cả
          </Link>
          {wallets.map((w) => (
            <Link key={w.id} href={href(year, w.id)} aria-current={walletId === w.id ? "page" : undefined} className={`${tab(walletId === w.id)} shrink-0`}>
              {w.name}
            </Link>
          ))}
        </nav>
      )}

      <table className="mt-3 w-full border-collapse">
        <caption className="sr-only">Gửi vào, rút ra và tiết kiệm ròng của từng tháng trong năm {year}</caption>
        <thead>
          <tr className="border-y border-rule align-bottom [&>th]:py-2 [&>th]:text-right [&>th]:font-normal">
            <th scope="col" className="label !text-left">
              Tháng
            </th>
            <th scope="col" className="label">
              Gửi vào
            </th>
            <th scope="col" className="label">
              Rút ra
            </th>
            <th scope="col" className="label">
              Tiết kiệm ròng
            </th>
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-rule [&_td]:py-2.5 [&_td]:text-right">
          {months.map((m, i) => {
            const isCurrent = m.month === current;
            return (
              <tr key={m.month} aria-current={isCurrent ? "date" : undefined} data-testid={`row-${m.month}`}>
                <th scope="row" className={`label !text-left font-normal ${isCurrent ? "!text-ink" : ""}`}>
                  <span className="sr-only">Tháng </span>
                  {i + 1}
                </th>
                <td>
                  <Cell amount={m.deposited} />
                </td>
                <td>
                  <Cell amount={m.withdrawn} />
                </td>
                <td>
                  <Net amount={m.net} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-[3px] border-double border-rule [&_td]:py-3 [&_td]:text-right" data-testid="year-totals">
            <th scope="row" className="label !text-left font-normal !text-ink">
              Cả năm
            </th>
            <td>
              <Cell amount={totals.deposited} />
            </td>
            <td>
              <Cell amount={totals.withdrawn} />
            </td>
            <td>
              <Net amount={totals.net} />
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-2 text-caption italic text-muted">Tiết kiệm ròng là số gửi vào trừ số rút ra trong tháng.</p>
    </section>
  );
}
