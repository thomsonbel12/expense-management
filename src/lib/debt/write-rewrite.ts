import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/types";
import type { PlannedDebtEvent } from "@/lib/entries/commit";

/** Writes a planRewrite result in one statement (replace_debt_events, migration 0009). */
export async function writeRewrite(
  supabase: SupabaseClient<Database>,
  plan: { drop: string[]; inserts: PlannedDebtEvent[] },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.rpc("replace_debt_events", { p_drop: plan.drop, p_plan: { debtEvents: plan.inserts } as unknown as Json });
  if (!error) return { ok: true };
  console.error("replace_debt_events", error);
  // 40001: an event it planned from was already gone (another tab changed the history)
  return { ok: false, error: error.code === "40001" ? "Sổ nợ vừa thay đổi ở nơi khác, bạn mở lại rồi thử nhé" : "Không lưu được, bạn thử lại nhé" };
}
