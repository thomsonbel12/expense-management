import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import type { Card } from "@/lib/cards";

type Db = SupabaseClient<Database>;

/** All of the signed-in user's cards (RLS scopes the rows), oldest first. */
export async function loadCards(supabase: Db): Promise<Card[]> {
  const { data, error } = await supabase.from("cards").select("id, name, due_day, late_rate_bp, created_at").order("created_at").order("id");
  if (error) throw new Error(`load cards: ${error.message}`);
  return data.map((c) => ({ id: c.id, name: c.name, dueDay: c.due_day, lateRateBp: c.late_rate_bp, createdAt: c.created_at }));
}

export type CardLink = { cardId: string; cardName: string; paid: boolean; debtId: string };

const CHUNK = 150;

/**
 * For each of `txnIds` that is a card purchase: its card, and whether its debt already has an event
 * (then amount, date and card are locked). Transactions not bought by card are absent from the map.
 */
export async function loadCardLinks(supabase: Db, txnIds: string[]): Promise<Map<string, CardLink>> {
  const links = new Map<string, CardLink>();
  const ids = [...new Set(txnIds)];
  if (ids.length === 0) return links;
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const [cards, ...results] = await Promise.all([
    loadCards(supabase),
    ...chunks.map((chunk) =>
      supabase
        .from("debts")
        .select("id, card_id, purchase_transaction_id, debt_events (id)")
        .in("purchase_transaction_id", chunk)
        .not("card_id", "is", null),
    ),
  ]);
  const names = new Map(cards.map((c) => [c.id, c.name]));
  for (const { data, error } of results) {
    if (error) throw new Error(`load card links: ${error.message}`);
    for (const d of data) {
      if (!d.purchase_transaction_id || !d.card_id) continue;
      links.set(d.purchase_transaction_id, {
        cardId: d.card_id,
        cardName: names.get(d.card_id) ?? "",
        paid: d.debt_events.length > 0,
        debtId: d.id,
      });
    }
  }
  return links;
}
