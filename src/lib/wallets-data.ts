import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { readAll } from "@/lib/db/read-all";
import { todayVN } from "@/lib/dates";
import { accruedInterest, rateText, savingsBalance, type CardPaymentFlow, type DebtCashFlow, type Flow, type SavingsMove, type Wallet } from "@/lib/wallets";

type Db = SupabaseClient<Database>;

/**
 * Every wallet and savings move of the signed-in user (RLS), moves newest first. Savings wallets with
 * a rate get their interest up to today added first (see accrueInterest).
 */
export async function loadWallets(supabase: Db): Promise<{ wallets: Wallet[]; moves: SavingsMove[] }> {
  const loaded = await readWallets(supabase);
  try {
    return (await accrueInterest(supabase, loaded.wallets, loaded.moves, todayVN())) ? await readWallets(supabase) : loaded;
  } catch (e) {
    console.error("accrueInterest", e); // the balances still show, just without today's interest
    return loaded;
  }
}

/**
 * Adds the interest each rated savings wallet earned since accruedOn, into one running `auto` interest
 * row per wallet per month (topped up and moved to today), and moves accruedOn to today. The
 * accruedOn guard makes a concurrent load a no-op. Returns whether anything was written.
 */
export async function accrueInterest(supabase: Db, wallets: Wallet[], moves: SavingsMove[], today: string): Promise<boolean> {
  let wrote = false;
  for (const w of wallets) {
    if (w.kind !== "savings" || !w.rateBp || !w.accruedOn || w.accruedOn >= today) continue;
    const { data, error } = await supabase.from("wallets").update({ accrued_on: today }).eq("id", w.id).eq("accrued_on", w.accruedOn).select("id");
    if (error) throw error;
    if (data.length === 0) continue; // another load got here first
    wrote = true;
    const amount = accruedInterest(savingsBalance(w, moves), w.rateBp, w.accruedOn, today);
    if (amount <= 0) continue;
    const running = moves.find((m) => m.walletId === w.id && m.auto && m.occurredOn.slice(0, 7) === today.slice(0, 7));
    const note = `Lãi tự tính ${rateText(w.rateBp)}`;
    const { error: me } = running
      ? await supabase.from("savings_moves").update({ amount: running.amount + amount, occurred_on: today, note }).eq("id", running.id)
      : await supabase.from("savings_moves").insert({ wallet_id: w.id, direction: "interest", amount, occurred_on: today, note, auto: true });
    if (me) throw me;
  }
  return wrote;
}

async function readWallets(supabase: Db): Promise<{ wallets: Wallet[]; moves: SavingsMove[] }> {
  const [wallets, moves] = await Promise.all([
    readAll((a, b) => supabase.from("wallets").select("id, kind, name, opening_balance, opened_on, goal_amount, goal_date, rate_bp, accrued_on").order("created_at").order("id").range(a, b), "wallets"),
    readAll(
      (a, b) =>
        supabase
          .from("savings_moves")
          .select("id, wallet_id, direction, amount, occurred_on, note, auto")
          .order("occurred_on", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id")
          .range(a, b),
      "savings moves",
    ),
  ]);
  return {
    wallets: wallets.map((w) => ({
      id: w.id,
      kind: w.kind as Wallet["kind"],
      name: w.name,
      openingBalance: w.opening_balance,
      openedOn: w.opened_on,
      goalAmount: w.goal_amount,
      goalDate: w.goal_date,
      rateBp: w.rate_bp,
      accruedOn: w.accrued_on,
    })),
    moves: moves.map(toMove),
  };
}

export function toMove(m: { id: string; wallet_id: string; direction: string; amount: number; occurred_on: string; note: string; auto?: boolean }): SavingsMove {
  return {
    id: m.id,
    walletId: m.wallet_id,
    direction: m.direction as SavingsMove["direction"],
    amount: m.amount,
    occurredOn: m.occurred_on,
    note: m.note,
    ...(m.auto ? { auto: true } : {}),
  };
}

/**
 * What the account balance is built from, from the day the account opened: income and expense rows
 * (card purchases flagged viaCard) and the principal of every payment on a card purchase (choice B).
 * Debts attached to a card later (no purchase_transaction_id) do not count: their expense, if any,
 * already left the account when it was recorded.
 */
export async function loadAccountFlows(supabase: Db, openedOn: string): Promise<{ flows: Flow[]; cardPayments: CardPaymentFlow[]; debtCash: DebtCashFlow[] }> {
  const [rows, purchases, debts] = await Promise.all([
    readAll(
      (a, b) =>
        supabase
          .from("transactions")
          .select("id, kind, amount, occurred_on, off_balance")
          .gte("occurred_on", openedOn)
          .order("occurred_on")
          .order("id")
          .range(a, b),
      "account flows",
    ),
    readAll(
      (a, b) =>
        supabase
          .from("debts")
          .select("id, purchase_transaction_id, debt_events (kind, on_date, principal_part)")
          .not("purchase_transaction_id", "is", null)
          .order("id")
          .range(a, b),
      "card purchases",
    ),
    // Sổ nợ entries flagged "Tiền đi qua tài khoản" (an opening, or a payment, or both)
    readAll(
      (a, b) =>
        supabase
          .from("debts")
          .select("id, direction, principal, start_date, cash, debt_events (kind, on_date, principal_part, cash)")
          .order("id")
          .range(a, b),
      "debt cash",
    ),
  ]);
  const debtCash: DebtCashFlow[] = debts.flatMap((d) => {
    const out = d.direction === "lent" ? -1 : 1; // lending takes money out; being repaid brings it back
    return [
      ...(d.cash ? [{ amount: out * d.principal, occurredOn: d.start_date }] : []),
      ...d.debt_events.filter((e) => e.cash && e.kind === "payment").map((e) => ({ amount: -out * e.principal_part, occurredOn: e.on_date })),
    ];
  });
  const viaCard = new Set(purchases.map((d) => d.purchase_transaction_id));
  return {
    flows: rows.map((t) => ({ kind: t.kind as Flow["kind"], amount: t.amount, occurredOn: t.occurred_on, ...(viaCard.has(t.id) ? { viaCard: true } : {}), ...(t.off_balance ? { offBalance: true } : {}) })),
    debtCash,
    cardPayments: purchases.flatMap((d) =>
      d.debt_events.filter((e) => e.kind === "payment" && e.principal_part > 0).map((e) => ({ principal: e.principal_part, occurredOn: e.on_date })),
    ),
  };
}
