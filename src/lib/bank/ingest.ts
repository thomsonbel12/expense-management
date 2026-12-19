import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { getEntryParser } from "@/lib/ai/parse";
import { bankContent, internalTransferWord, readBankNotification, type BankMovement } from "./notification";

type Db = SupabaseClient<Database>;

export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

export type IngestResult =
  | { saved: true; kind: "expense" | "income"; amount: number; category: string }
  | { saved: false; reason: "not_transaction" | "duplicate" }
  | { saved: false; reason: "pending"; word: string };

// the same notice fired twice by the Shortcut
const REPEAT_MS = 2 * 60_000;
// the same spend already typed in by hand (or scanned) a little earlier
const TYPED_MS = 6 * 3_600_000;

/** A skip-word notice waits in Chờ xác nhận; the same notice fired twice in a row is kept once. */
async function holdForReview(db: Db, userId: string, movement: BankMovement, note: string, word: string, today: string, now: number): Promise<IngestResult> {
  const { data: recent, error } = await db
    .from("bank_pending")
    .select("created_at")
    .eq("user_id", userId)
    .eq("kind", movement.kind)
    .eq("amount", movement.amount)
    .eq("occurred_on", today);
  if (error) throw new Error(`ingest pending check: ${error.message}`);
  if (recent.some((p) => now - Date.parse(p.created_at) < REPEAT_MS)) return { saved: false, reason: "duplicate" };
  const { error: insertError } = await db
    .from("bank_pending")
    .insert({ user_id: userId, kind: movement.kind, amount: movement.amount, occurred_on: today, note: note.slice(0, 300), word: word.slice(0, 60) });
  if (insertError) throw new Error(`ingest pending insert: ${insertError.message}`);
  return { saved: false, reason: "pending", word };
}

/**
 * Records one bank notification for `userId` with the service-role client (every query is filtered
 * by user_id here). Amount and direction come from the text itself; the AI only picks the category
 * and is skipped, falling back to Khác, when the day's bank quota is spent or it fails.
 */
export async function ingestBankText(db: Db, userId: string, text: string, today: string, now = Date.now()): Promise<IngestResult> {
  const movement = readBankNotification(text);
  if (!movement) return { saved: false, reason: "not_transaction" };

  // money moved between the user's own accounts (MoMo top-up, savings) is neither spent nor earned
  const { data: profile, error: profileError } = await db.from("profiles").select("ingest_skip_words, ingest_review_all").eq("user_id", userId).maybeSingle();
  if (profileError) throw new Error(`ingest profile: ${profileError.message}`);
  const word = internalTransferWord(text, profile?.ingest_skip_words ?? []);
  if (word || profile?.ingest_review_all) return holdForReview(db, userId, movement, bankContent(text) ?? text.slice(0, 300), word ?? "", today, now);

  const { data: recent, error: dupError } = await db
    .from("transactions")
    .select("source, created_at")
    .eq("user_id", userId)
    .eq("kind", movement.kind)
    .eq("amount", movement.amount)
    .eq("occurred_on", today);
  if (dupError) throw new Error(`ingest dup check: ${dupError.message}`);
  const duplicate = recent.some((t) => {
    const age = now - Date.parse(t.created_at);
    return t.source === "bank" ? age < REPEAT_MS : ["text", "receipt", "manual"].includes(t.source) && age < TYPED_MS;
  });
  if (duplicate) return { saved: false, reason: "duplicate" };

  const { data: cats, error: catError } = await db.from("categories").select("id, name, kind, system_key").eq("user_id", userId);
  if (catError) throw new Error(`ingest categories: ${catError.message}`);
  const ofKind = cats.filter((c) => c.kind === movement.kind);
  const fallback = ofKind.find((c) => c.system_key === (movement.kind === "expense" ? "khac_chi" : "khac_thu")) ?? ofKind[0];
  if (!fallback) throw new Error("ingest: no category");

  let category = fallback;
  let note = bankContent(text);
  const { data: allowed, error: quotaError } = await db.rpc("consume_bank_quota", { p_user: userId, p_day: today });
  if (quotaError) console.error("consume_bank_quota", quotaError);
  if (allowed === true) {
    try {
      const entry = await getEntryParser().parse(
        // the transfer description reads like a typed entry; an email's opening lines would only be noise
        { text: note ? `${movement.kind === "expense" ? "chi" : "nhận"} ${movement.amount}đ ${note}` : text.slice(0, 500) },
        { today, categories: cats.map((c) => ({ name: c.name, kind: c.kind as "expense" | "income" })), openDebtPeople: [] },
      );
      category = ofKind.find((c) => c.name === entry.categoryName) ?? fallback;
      note ??= entry.note;
    } catch (e) {
      console.error("ingest parse", e);
    }
  }

  const { error } = await db.from("transactions").insert({
    user_id: userId,
    kind: movement.kind,
    category_id: category.id,
    amount: movement.amount,
    occurred_on: today,
    note: (note ?? "").slice(0, 300),
    source: "bank",
  });
  if (error) throw new Error(`ingest insert: ${error.message}`);
  return { saved: true, kind: movement.kind, amount: movement.amount, category: category.name };
}
