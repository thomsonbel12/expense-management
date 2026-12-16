"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/db/types";
import { todayVN } from "@/lib/dates";
import { DebtError, snapshot } from "@/lib/debt/debt";
import { getEntryParser } from "@/lib/ai/parse";
import { consumeQuota, QuotaExceededError } from "@/lib/ai/quota";
import type { ParseContext, ParseInput, ParsedEntry } from "@/lib/ai/schema";
import {
  EntryError,
  normalizePerson,
  planCommit,
  type EntryDraft,
  type OpenDebt,
  type TxnDraft,
} from "@/lib/entries/commit";

type Db = SupabaseClient<Database>;
type InterpretResult = { ok: true; entry: ParsedEntry } | { ok: false; error: "QUOTA" | "AI_ERROR" };
type WriteResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";

// ------------------------------------------------------------------ loading

async function loadDebts(supabase: Db): Promise<OpenDebt[]> {
  const { data, error } = await supabase
    .from("debts")
    .select(
      "id, person, direction, principal, rate_bp, start_date, created_at, debt_events (kind, on_date, amount, interest_part, principal_part, created_at)",
    )
    .order("start_date")
    .order("created_at");
  if (error) throw new Error(`load debts: ${error.message}`);
  return data.map((d) => ({
    id: d.id,
    person: d.person,
    direction: d.direction as OpenDebt["direction"],
    terms: { principal: d.principal, rateBp: d.rate_bp, startDate: d.start_date },
    events: [...d.debt_events]
      // replay keeps same-day events in this order
      .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
      .map((e) => ({
        kind: e.kind as "payment" | "adjustment",
        onDate: e.on_date,
        amount: e.amount,
        interestPart: e.interest_part,
        principalPart: e.principal_part,
      })),
  }));
}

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
  const base64 = Buffer.from(await blob.arrayBuffer()).toString("base64");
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
  }),
  z.object({
    type: z.literal("debt_open"),
    direction,
    person: z.string().trim().min(1).max(60),
    principal: amount,
    ratePercent: z.number().min(0).max(100),
    date: isoDate,
    note,
  }),
  z.object({
    type: z.literal("debt_payment"),
    direction,
    person: z.string().trim().min(1).max(60),
    amount,
    date: isoDate,
    note,
  }),
]);

async function interestCategoryIds(supabase: Db): Promise<{ lai_cho_muon: string; lai_di_vay: string }> {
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
    const [debts, cats] =
      valid.type === "debt_payment"
        ? await Promise.all([loadDebts(supabase), interestCategoryIds(supabase)])
        : [[], { lai_cho_muon: "", lai_di_vay: "" }];
    plan = planCommit(valid, debts, cats);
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

/** Edits a transaction. Interest rows from debts (source "debt") are edited through Sổ nợ. */
export async function updateTransaction(id: string, draft: TxnDraft): Promise<WriteResult> {
  await requireUser();
  const parsed = TxnDraftSchema.safeParse(draft);
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return { ok: false, error: "Thông tin chưa đúng, bạn kiểm tra lại nhé" };
  }
  const d = parsed.data;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("transactions")
    .update({ kind: d.kind, category_id: d.categoryId, amount: d.amount, occurred_on: d.date, note: d.note.trim() })
    .eq("id", id)
    .neq("source", "debt")
    .select("id");
  if (error) {
    console.error("updateTransaction", error);
    return { ok: false, error: SAVE_FAILED };
  }
  if (data.length === 0) return { ok: false, error: "Không sửa được khoản này" };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<WriteResult> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Không xoá được khoản này" };
  const supabase = await createServerSupabase();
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
