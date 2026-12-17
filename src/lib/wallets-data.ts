import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { readAll } from "@/lib/db/read-all";
import type { Flow, SavingsMove, Wallet } from "@/lib/wallets";

type Db = SupabaseClient<Database>;

/** Every wallet and savings move of the signed-in user (RLS), moves newest first. */
export async function loadWallets(supabase: Db): Promise<{ wallets: Wallet[]; moves: SavingsMove[] }> {
  const [wallets, moves] = await Promise.all([
    readAll((a, b) => supabase.from("wallets").select("id, kind, name, opening_balance, opened_on").order("created_at").order("id").range(a, b), "wallets"),
    readAll(
      (a, b) =>
        supabase
          .from("savings_moves")
          .select("id, wallet_id, direction, amount, occurred_on, note")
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
    })),
    moves: moves.map(toMove),
  };
}

export function toMove(m: { id: string; wallet_id: string; direction: string; amount: number; occurred_on: string; note: string }): SavingsMove {
  return {
    id: m.id,
    walletId: m.wallet_id,
    direction: m.direction as SavingsMove["direction"],
    amount: m.amount,
    occurredOn: m.occurred_on,
    note: m.note,
  };
}

/** Income and expense rows from the day the account opened: what the account balance is built from. */
export async function loadAccountFlows(supabase: Db, openedOn: string): Promise<Flow[]> {
  const rows = await readAll(
    (a, b) =>
      supabase
        .from("transactions")
        .select("id, kind, amount, occurred_on")
        .gte("occurred_on", openedOn)
        .order("occurred_on")
        .order("id")
        .range(a, b),
    "account flows",
  );
  return rows.map((t) => ({ kind: t.kind as Flow["kind"], amount: t.amount, occurredOn: t.occurred_on }));
}
