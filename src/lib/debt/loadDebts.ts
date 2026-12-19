import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import type { DebtEvent } from "@/lib/debt/debt";
import type { OpenDebt } from "@/lib/entries/commit";

type Db = SupabaseClient<Database>;

export type StoredEvent = DebtEvent & { id: string; note: string; createdAt: string; cash: boolean };

/** A debt as stored, with its events in replay order (date, then insertion). */
export type StoredDebt = OpenDebt & {
  note: string;
  createdAt: string;
  events: StoredEvent[];
  /** Tiền đi qua tài khoản when it was opened */
  cash: boolean;
  /** Giữ hộ: someone else's money you are keeping (borrowed, no interest) */
  held?: boolean;
  /** the card this debt belongs to (migration 0008) */
  cardId: string | null;
  /** hạn trả (optional, migration 0019) */
  dueDate?: string | null;
  /** the expense that created it, when it is a card purchase */
  purchaseTransactionId: string | null;
};

/** All of the signed-in user's debts (RLS scopes the rows), oldest first. */
export async function loadDebts(supabase: Db): Promise<StoredDebt[]> {
  const { data, error } = await supabase
    .from("debts")
    .select(
      "id, person, direction, principal, rate_bp, start_date, note, created_at, card_id, purchase_transaction_id, cash, held, due_date, debt_events (id, kind, on_date, amount, interest_part, principal_part, note, created_at, cash)",
    )
    .order("start_date")
    .order("created_at");
  if (error) throw new Error(`load debts: ${error.message}`);
  return data.map((d) => ({
    id: d.id,
    person: d.person,
    direction: d.direction as StoredDebt["direction"],
    note: d.note,
    createdAt: d.created_at,
    cardId: d.card_id,
    cash: d.cash,
    held: d.held,
    dueDate: d.due_date,
    purchaseTransactionId: d.purchase_transaction_id,
    terms: { principal: d.principal, rateBp: d.rate_bp, startDate: d.start_date },
    events: [...d.debt_events]
      // replay keeps same-day events in insertion order
      .sort((a, b) =>
        a.on_date !== b.on_date ? (a.on_date < b.on_date ? -1 : 1) : a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
      )
      .map((e) => ({
        id: e.id,
        kind: e.kind as "payment" | "adjustment",
        onDate: e.on_date,
        amount: e.amount,
        interestPart: e.interest_part,
        principalPart: e.principal_part,
        note: e.note,
        createdAt: e.created_at,
        cash: e.cash,
      })),
  }));
}

export async function interestCategoryIds(supabase: Db): Promise<{ lai_cho_muon: string; lai_di_vay: string }> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, system_key")
    .in("system_key", ["lai_cho_muon", "lai_di_vay"]);
  if (error) throw new Error(`load interest categories: ${error.message}`);
  const find = (key: string) => {
    const id = data.find((c) => c.system_key === key)?.id;
    if (!id) throw new Error(`missing system category ${key}`);
    return id;
  };
  return { lai_cho_muon: find("lai_cho_muon"), lai_di_vay: find("lai_di_vay") };
}
