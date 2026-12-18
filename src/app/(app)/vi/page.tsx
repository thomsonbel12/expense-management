import MovesList from "@/components/wallets/MovesList";
import SavingsTable from "@/components/wallets/SavingsTable";
import WalletBlocks from "@/components/wallets/WalletBlocks";
import type { MoveRow, WalletView } from "@/components/wallets/types";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { monthOf, todayVN } from "@/lib/dates";
import { createServerSupabase } from "@/lib/supabase/server";
import { accountBalance, savingsBalance, savingsYear } from "@/lib/wallets";
import { loadAccountFlows, loadWallets } from "@/lib/wallets-data";
import { cardSummaries, upcomingCharge, upcomingText } from "@/lib/cards";
import { loadCards } from "@/lib/cards-data";
import { loadDebts } from "@/lib/debt/loadDebts";

/** `?y=` as a year 2000-2099, else the current one. */
function yearParam(y: string | undefined, fallback: number): number {
  return y && /^20\d\d$/.test(y) ? Number(y) : fallback;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ y?: string; w?: string }> }) {
  const { y, w } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const today = todayVN();
  const year = yearParam(y, Number(today.slice(0, 4)));

  const [{ wallets, moves }, cards, debts] = await Promise.all([loadWallets(supabase), loadCards(supabase), loadDebts(supabase)]);
  const upcoming = upcomingCharge(cardSummaries(cards, debts, today));
  const accountWallet = wallets.find((x) => x.kind === "account") ?? null;
  const savingsWallets = wallets.filter((x) => x.kind === "savings");
  const { flows, cardPayments, debtCash } = accountWallet ? await loadAccountFlows(supabase, accountWallet.openedOn) : { flows: [], cardPayments: [], debtCash: [] };

  const account: WalletView | null = accountWallet && { ...accountWallet, balance: accountBalance(accountWallet, flows, moves, undefined, cardPayments, debtCash) };
  const savings: WalletView[] = savingsWallets.map((x) => ({ ...x, balance: savingsBalance(x, moves) }));
  const walletId = w && savingsWallets.some((x) => x.id === w) ? w : null;
  const { months, totals } = savingsYear(moves, year, walletId ? [walletId] : savingsWallets.map((x) => x.id));
  const nameOf = new Map(savingsWallets.map((x) => [x.id, x.name]));
  const rows: MoveRow[] = moves
    .filter((m) => nameOf.has(m.walletId))
    .map((m) => ({ id: m.id, walletId: m.walletId, walletName: nameOf.get(m.walletId)!, direction: m.direction, amount: m.amount, occurredOn: m.occurredOn, note: m.note ?? "" }));

  return (
    <>
      <ScreenHeader title="Ví" back={{ href: "/", label: "Trang chính" }} />
      <WalletBlocks account={account} savings={savings} today={today} upcoming={upcoming && upcomingText(upcoming)} />
      {savings.length > 0 && (
        <>
          <SavingsTable
            year={year}
            months={months}
            totals={totals}
            current={monthOf(today)}
            wallets={savingsWallets.map((x) => ({ id: x.id, name: x.name }))}
            walletId={walletId}
          />
          <MovesList rows={rows} savings={savings} today={today} />
        </>
      )}
    </>
  );
}
