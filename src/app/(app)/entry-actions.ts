"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/db/types";
import { monthOf, todayVN } from "@/lib/dates";
import { readAll } from "@/lib/db/read-all";
import { budgetAlertText, monthSummary } from "@/lib/summary";
import { shortDong } from "@/lib/wallets";
import type { MonthTotals } from "@/lib/surplus";
import { DebtError, snapshot } from "@/lib/debt/debt";
import { interestCategoryIds, loadDebts } from "@/lib/debt/loadDebts";
import { getEntryParser } from "@/lib/ai/parse";
import { consumeQuota, QuotaExceededError } from "@/lib/ai/quota";
import { isAcceptableReceipt, MAX_RECEIPT_BYTES } from "@/lib/image/receipt";
import type { ParseContext, ParseInput, ParsedEntry } from "@/lib/ai/schema";
import {
  assertNotAfterToday,
  EntryError,
  normalizePerson,
  planCommit,
  type EntryDraft,
  type OpenDebt,
  type TxnDraft,
} from "@/lib/entries/commit";
import { paidPurchaseMessage, purchaseEdit, purchaseEditBlocked, type PurchaseLink } from "@/lib/cards";
import { loadCards } from "@/lib/cards-data";

type Db = SupabaseClient<Database>;
type InterpretResult = { ok: true; entry: ParsedEntry } | { ok: false; error: "QUOTA" | "AI_ERROR" };
type WriteResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";

// ------------------------------------------------------------------ loading

function isOpen(d: OpenDebt, today: string): boolean {
  return snapshot(d.terms, d.events, today).status === "open";
}

async function parseContext(supabase: Db, today: string): Promise<{ ctx: ParseContext; debts: OpenDebt[] }> {
  const [{ data: cats, error }, debts] = await Promise.all([
    supabase.from("categories").select("name, kind").order("created_at"),
    loadDebts(supabase),
  ]);
  if (error) throw new Error(`load categories: ${error.message}`);
  const people = new Map<string, string>();
  for (const d of debts) if (isOpen(d, today)) people.set(normalizePerson(d.person), d.person);
  return {
    ctx: {
      today,
      categories: cats.map((c) => ({ name: c.name, kind: c.kind as "expense" | "income" })),
      openDebtPeople: [...people.values()],
    },
    debts,
  };
}

/** A repayment phrase ("Tuấn trả 3tr") rarely says the direction: take it from the person's open debts. */
function fillPaymentDirection(entry: ParsedEntry, debts: OpenDebt[], today: string): ParsedEntry {
  if (entry.type !== "debt_payment" || entry.direction !== null || !entry.person) return entry;
  const key = normalizePerson(entry.person);
  const directions = new Set(
    debts.filter((d) => normalizePerson(d.person) === key && isOpen(d, today)).map((d) => d.direction),
  );
  if (directions.size === 1) return { ...entry, direction: [...directions][0] };
  return {
    ...entry,
    direction: "lent",
    uncertainFields: entry.uncertainFields.includes("direction")
      ? entry.uncertainFields
      : [...entry.uncertainFields, "direction"],
  };
}

async function interpret(input: ParseInput): Promise<InterpretResult> {
  const user = await requireUser();
  try {
    await consumeQuota(user);
  } catch (e) {
    if (e instanceof QuotaExceededError) return { ok: false, error: "QUOTA" };
    console.error("consumeQuota", e);
    return { ok: false, error: "AI_ERROR" };
  }
  try {
    const supabase = await createServerSupabase();
    const today = todayVN();
    const { ctx, debts } = await parseContext(supabase, today);
    const entry = await getEntryParser().parse(input, ctx);
    return { ok: true, entry: fillPaymentDirection(entry, debts, today) };
  } catch (e) {
    console.error("interpret", e);
    return { ok: false, error: "AI_ERROR" };
  }
}

// ------------------------------------------------------------------ AI

export async function interpretText(text: string): Promise<InterpretResult> {
  const input = typeof text === "string" ? text.trim().slice(0, 500) : "";
  if (!input) return { ok: false, error: "AI_ERROR" };
  return interpret({ text: input });
}

function isOwnReceiptPath(path: unknown, userId: string): path is string {
  return (
    typeof path === "string" &&
    new RegExp(`^${userId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.jpg$`).test(path)
  );
}

/** The client uploads the compressed photo to receipts/<uid>/<uuid>.jpg first. */
export async function interpretReceipt(
  receiptPath: string,
): Promise<(InterpretResult & { receiptPath: string }) | { ok: false; error: "BAD_PATH"; receiptPath: string }> {
  const user = await requireUser();
  if (!isOwnReceiptPath(receiptPath, user.id)) return { ok: false, error: "BAD_PATH", receiptPath: String(receiptPath) };
  const supabase = await createServerSupabase();
  const { data: blob, error } = await supabase.storage.from("receipts").download(receiptPath);
  if (error || !blob) {
    console.error("download receipt", error);
    return { ok: false, error: "AI_ERROR", receiptPath };
  }
  // checked before anything is read into memory or sent to the AI
  const bytes = blob.size <= MAX_RECEIPT_BYTES ? new Uint8Array(await blob.arrayBuffer()) : null;
  if (!bytes || !isAcceptableReceipt(bytes)) {
    console.error("receipt refused", { size: blob.size, type: blob.type });
    return { ok: false, error: "AI_ERROR", receiptPath };
  }
  const base64 = Buffer.from(bytes).toString("base64");
  const result = await interpret({ image: { base64, mediaType: "image/jpeg" } });
  return { ...result, receiptPath };
}

// ------------------------------------------------------------------ writes

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s);
const amount = z.number().int().positive().max(1_000_000_000_000);
const note = z.string().max(300);
const direction = z.enum(["lent", "borrowed"]);
const txnKind = z.enum(["expense", "income"]);

const TxnDraftSchema = z.object({ kind: txnKind, categoryId: z.uuid(), amount, date: isoDate, note });

const EntryDraftSchema = z.discriminatedUnion("type", [
  TxnDraftSchema.extend({
    type: z.literal("transaction"),
    receiptPath: z.string().optional(),
    source: z.enum(["text", "receipt", "manual", "recurring"]),
    recurringItemId: z.uuid().optional(),
    cardId: z.uuid().optional(),
  }),
  z.object({
    type: z.literal("debt_open"),
    direction,
    person: z.string().trim().min(1).max(60),
    principal: amount,
    ratePercent: z.number().min(0).max(100),
    date: isoDate,
    note,
    cash: z.boolean(),
    held: z.boolean().optional(),
    dueDate: isoDate.optional(),
  }),
  z.object({
    type: z.literal("debt_payment"),
    direction,
    person: z.string().trim().min(1).max(60),
    amount,
    date: isoDate,
    note,
    cash: z.boolean(),
  }),
]);

export async function commitEntry(
  draft: EntryDraft,
): Promise<{ ok: true; savedIds: string[] } | { ok: false; error: string; owed?: number }> {
  const user = await requireUser();
  const parsed = EntryDraftSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, error: "Thông tin chưa đúng, bạn kiểm tra lại nhé" };
  const valid = parsed.data as EntryDraft;
  if (valid.type === "transaction" && valid.receiptPath !== undefined && !isOwnReceiptPath(valid.receiptPath, user.id)) {
    return { ok: false, error: "Ảnh hoá đơn không hợp lệ" };
  }

  const supabase = await createServerSupabase();
  let plan;
  try {
    if (valid.type === "debt_payment") assertNotAfterToday(valid.date, todayVN());
    const [debts, cats] =
      valid.type === "debt_payment"
        ? await Promise.all([loadDebts(supabase), interestCategoryIds(supabase)])
        : [[], { lai_cho_muon: "", lai_di_vay: "" }];
    const cards = valid.type === "transaction" && valid.cardId !== undefined ? await loadCards(supabase) : [];
    plan = planCommit(valid, debts, cats, cards);
  } catch (e) {
    if (e instanceof DebtError) return { ok: false, error: e.message, ...(e.owed !== undefined ? { owed: e.owed } : {}) };
    if (e instanceof EntryError) return { ok: false, error: e.message };
    console.error("planCommit", e);
    return { ok: false, error: SAVE_FAILED };
  }

  const { data, error } = await supabase.rpc("commit_entry", { p_plan: plan.inserts as unknown as Json });
  if (error) {
    console.error("commit_entry", error);
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return { ok: true, savedIds: data ?? [] };
}

/**
 * The card debt this expense opened, if it was bought by card. Its card is null once the card was
 * deleted (it was paid off); the debt's person still carries the card's name.
 */
async function purchaseLink(supabase: Db, txnId: string): Promise<(PurchaseLink & { debtId: string }) | null> {
  const { data, error } = await supabase
    .from("debts")
    .select("id, person, card_id, debt_events (id), cards (name)")
    .eq("purchase_transaction_id", txnId)
    .maybeSingle();
  if (error) throw new Error(`purchase link: ${error.message}`);
  if (!data) return null;
  const card = Array.isArray(data.cards) ? data.cards[0] : data.cards;
  return { debtId: data.id, cardId: data.card_id, cardName: card?.name ?? data.person, events: data.debt_events.length };
}

const UpdateDraftSchema = TxnDraftSchema.extend({ cardId: z.uuid().nullable().optional() });

/**
 * Edits a transaction. Interest rows from debts (source "debt") are edited through Sổ nợ.
 * A card purchase keeps its debt in step (amount, date, note, card); once the card has been paid
 * on that purchase, amount, date and card are locked ("Món này đã trả một phần qua thẻ …").
 * `cardId` undefined keeps the card as it is; null means "Tài khoản".
 */
export async function updateTransaction(id: string, draft: TxnDraft & { cardId?: string | null }): Promise<WriteResult> {
  await requireUser();
  const parsed = UpdateDraftSchema.safeParse(draft);
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return { ok: false, error: "Thông tin chưa đúng, bạn kiểm tra lại nhé" };
  }
  const d = parsed.data;
  const supabase = await createServerSupabase();
  try {
    const [{ data: current, error: readError }, link] = await Promise.all([
      supabase.from("transactions").select("amount, occurred_on, source").eq("id", id).maybeSingle(),
      purchaseLink(supabase, id),
    ]);
    if (readError) throw new Error(readError.message);
    if (!current || current.source === "debt") return { ok: false, error: "Không sửa được khoản này" };

    const edit = purchaseEdit(link, { amount: current.amount, date: current.occurred_on }, d);
    if (!edit.ok) return { ok: false, error: edit.error };
    const { newCard, change } = edit;

    let newCardName = "";
    if (newCard !== null && change.card) {
      const card = (await loadCards(supabase)).find((c) => c.id === newCard);
      if (!card) return { ok: false, error: "Không tìm thấy thẻ này" };
      newCardName = card.name;
    }

    const { data, error } = await supabase
      .from("transactions")
      .update({ kind: d.kind, category_id: d.categoryId, amount: d.amount, occurred_on: d.date, note: d.note.trim() })
      .eq("id", id)
      .neq("source", "debt")
      .select("id");
    if (error) throw new Error(error.message);
    if (data.length === 0) return { ok: false, error: "Không sửa được khoản này" };

    // the debt follows the expense; not in one statement with it (Ruling in the plan ledger)
    if (link && !change.card) {
      const { error: debtError } = await supabase
        .from("debts")
        .update({ principal: d.amount, start_date: d.date, note: d.note.trim() })
        .eq("id", link.debtId);
      if (debtError) throw new Error(`card debt: ${debtError.message}`);
    } else if (change.card) {
      if (link) {
        const { error: delError } = await supabase.from("debts").delete().eq("id", link.debtId);
        if (delError) throw new Error(`card debt delete: ${delError.message}`);
      }
      if (newCard !== null) {
        const { error: insError } = await supabase.from("debts").insert({
          direction: "borrowed",
          person: newCardName.trim(),
          principal: d.amount,
          rate_bp: 0,
          start_date: d.date,
          note: d.note.trim(),
          card_id: newCard,
          purchase_transaction_id: id,
        });
        if (insError) throw new Error(`card debt insert: ${insError.message}`);
      }
    }
  } catch (e) {
    console.error("updateTransaction", e);
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<WriteResult> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Không xoá được khoản này" };
  const supabase = await createServerSupabase();
  try {
    const link = await purchaseLink(supabase, id);
    if (link && purchaseEditBlocked(link.events, { delete: true })) return { ok: false, error: paidPurchaseMessage(link.cardName) };
  } catch (e) {
    console.error("deleteTransaction link", e);
    return { ok: false, error: "Không xoá được, bạn thử lại nhé" };
  }
  // an unpaid card purchase's debt goes with it (foreign key cascade)
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .neq("source", "debt")
    .select("receipt_path");
  if (error) {
    console.error("deleteTransaction", error);
    return { ok: false, error: "Không xoá được, bạn thử lại nhé" };
  }
  if (data.length === 0) return { ok: false, error: "Không xoá được khoản này" };
  const receipt = data[0].receipt_path;
  if (receipt) {
    // best effort: a leftover photo is harmless, the row is already gone
    const { error: rmError } = await supabase.storage.from("receipts").remove([receipt]);
    if (rmError) console.error("remove receipt", rmError);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const RECEIPT_URL_SECONDS = 300;

/**
 * A short-lived link to a transaction's receipt photo. Made with the user's own client:
 * RLS finds only their row and storage policies sign only their own folder.
 */
export async function receiptUrl(txnId: string): Promise<{ ok: true; url: string } | { ok: false }> {
  await requireUser();
  if (!z.uuid().safeParse(txnId).success) return { ok: false };
  const supabase = await createServerSupabase();
  const { data: row, error } = await supabase.from("transactions").select("receipt_path").eq("id", txnId).maybeSingle();
  if (error || !row?.receipt_path) {
    if (error) console.error("receiptUrl", error);
    return { ok: false };
  }
  const { data, error: signError } = await supabase.storage.from("receipts").createSignedUrl(row.receipt_path, RECEIPT_URL_SECONDS);
  if (signError || !data) {
    console.error("receiptUrl sign", signError);
    return { ok: false };
  }
  return { ok: true, url: data.signedUrl };
}

/**
 * A month's saved income and expense (loans excluded, as in the Trang chính hero), for the
 * confirm card's surplus line. Read with the user's own client, so RLS limits it to their rows.
 */
export async function monthTotals(month: string): Promise<({ ok: true } & MonthTotals) | { ok: false }> {
  await requireUser();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false };
  const supabase = await createServerSupabase();
  try {
    const rows = await readAll(
      (a, b) =>
        supabase
          .from("transactions")
          .select("id, kind, category_id, amount, occurred_on, recurring_item_id")
          .gte("occurred_on", `${month}-01`)
          .lte("occurred_on", `${month}-31`)
          .order("occurred_on")
          .order("id")
          .range(a, b),
      "month totals",
    );
    const { income, expense } = monthSummary(
      rows.map((r) => ({ id: r.id, kind: r.kind as "expense" | "income", categoryId: r.category_id, amount: Number(r.amount), occurredOn: r.occurred_on })),
      month,
    );
    // recurring expenses not posted this month yet (same "logged" rule as the Trang chính banner);
    // a month that is over has nothing left to come
    const thisMonth = monthOf(todayVN());
    const past = month < thisMonth;
    let pending = 0;
    if (!past) {
      const { data: items, error } = await supabase.from("recurring_items").select("id, amount").eq("active", true).eq("kind", "expense");
      if (error) throw new Error(`month totals recurring: ${error.message}`);
      const logged = new Set(rows.flatMap((r) => (r.recurring_item_id ? [r.recurring_item_id] : [])));
      pending = (items ?? []).filter((i) => !logged.has(i.id)).reduce((sum, i) => sum + Number(i.amount), 0);
    }
    return { ok: true, income, expense, pending, past };
  } catch (e) {
    console.error("monthTotals", e);
    return { ok: false };
  }
}

/** After saving an expense: a warning when its category is at 80% of its month budget or over it, else null. */
export async function budgetAlert(categoryId: string, date: string): Promise<string | null> {
  await requireUser();
  if (!z.uuid().safeParse(categoryId).success || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const month = date.slice(0, 7);
  const supabase = await createServerSupabase();
  try {
    const { data: cat } = await supabase.from("categories").select("name, kind, monthly_budget").eq("id", categoryId).maybeSingle();
    if (!cat || cat.kind !== "expense" || !cat.monthly_budget) return null;
    const rows = await readAll(
      (a, b) =>
        supabase.from("transactions").select("id, amount").eq("category_id", categoryId).eq("kind", "expense").gte("occurred_on", `${month}-01`).lte("occurred_on", `${month}-31`).order("id").range(a, b),
      "budget alert",
    );
    return budgetAlertText(cat.name, rows.reduce((n, r) => n + Number(r.amount), 0), cat.monthly_budget, shortDong);
  } catch (e) {
    console.error("budgetAlert", e);
    return null;
  }
}
