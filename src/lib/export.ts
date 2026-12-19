import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/db/types";
import { readAll } from "@/lib/db/read-all";
import type { Txn } from "@/lib/summary";
import { MAX_DONG } from "@/lib/wallets";

type Db = SupabaseClient<Database>;

export { MAX_RESTORE_BYTES } from "./restore-limit";

// ---------------------------------------------------------------- bundle schema

const uuid = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timestamp = z.string().min(1).max(64);
const kind = z.enum(["expense", "income"]);
const dong = z.number().int().safe();
const positiveDong = dong.positive();
const text = (max: number) => z.string().max(max);
// rows carry the exporter's user_id; restore ignores it and writes the caller's id
const owner = { user_id: uuid.optional() };

const CategorySchema = z.object({
  id: uuid,
  ...owner,
  name: z.string().trim().min(1).max(200),
  kind,
  icon: text(32),
  system_key: z.string().max(40).nullable(),
  created_at: timestamp,
  monthly_budget: positiveDong.max(MAX_DONG).nullable().optional(),
});

const TransactionSchema = z.object({
  id: uuid,
  ...owner,
  kind,
  category_id: uuid,
  amount: positiveDong,
  occurred_on: isoDate,
  note: text(5000),
  receipt_path: z.string().max(300).nullable(),
  source: z.enum(["text", "receipt", "manual", "recurring", "debt", "bank"]),
  recurring_item_id: uuid.nullable(),
  debt_event_id: uuid.nullable(),
  created_at: timestamp,
  // added with the cash flag (migration 0010); older backups do not have it
  off_balance: z.boolean().optional(),
});

const DebtSchema = z.object({
  id: uuid,
  ...owner,
  direction: z.enum(["lent", "borrowed"]),
  person: z.string().trim().min(1).max(200),
  principal: positiveDong,
  rate_bp: z.number().int().min(0).max(1_000_000),
  start_date: isoDate,
  note: text(5000),
  created_at: timestamp,
  // added with cards (migration 0008); a backup made before has neither
  card_id: uuid.nullable().optional(),
  purchase_transaction_id: uuid.nullable().optional(),
  cash: z.boolean().optional(),
  // shortcut: added with Giữ hộ (0016); restore_bundle does not read it yet, so a restored held debt comes back as Đi mượn. Teach restore_bundle when it is next rewritten.
  held: z.boolean().optional(),
});

const CardSchema = z.object({
  id: uuid,
  ...owner,
  name: z.string().trim().min(1).max(40),
  due_day: z.number().int().min(1).max(31).nullable(),
  late_rate_bp: z.number().int().min(0).max(10_000),
  created_at: timestamp,
});

const DebtEventSchema = z.object({
  id: uuid,
  ...owner,
  debt_id: uuid,
  kind: z.enum(["payment", "adjustment"]),
  on_date: isoDate,
  amount: dong,
  interest_part: dong,
  principal_part: dong,
  note: text(5000),
  created_at: timestamp,
  cash: z.boolean().optional(),
});

const RecurringItemSchema = z.object({
  id: uuid,
  ...owner,
  kind,
  category_id: uuid,
  amount: positiveDong,
  day_of_month: z.number().int().min(1).max(31),
  note: text(5000),
  active: z.boolean(),
  created_at: timestamp,
});

const WalletSchema = z.object({
  id: uuid,
  ...owner,
  kind: z.enum(["account", "savings"]),
  name: z.string().trim().min(1).max(40),
  opening_balance: dong.min(-MAX_DONG).max(MAX_DONG),
  opened_on: isoDate,
  created_at: timestamp,
  // added with goals (migration 0011); older backups do not have them
  goal_amount: positiveDong.max(MAX_DONG).nullable().optional(),
  goal_date: isoDate.nullable().optional(),
});

const SavingsMoveSchema = z.object({
  id: uuid,
  ...owner,
  wallet_id: uuid,
  direction: z.enum(["deposit", "withdraw", "interest", "adjust"]),
  amount: positiveDong.max(MAX_DONG),
  occurred_on: isoDate,
  note: text(300),
  created_at: timestamp,
});

const BundleSchema = z.object({
  version: z.literal(1),
  exportedAt: timestamp,
  profile: z.object({ monthly_budget: dong.min(0).nullable() }),
  categories: z.array(CategorySchema).max(1000),
  transactions: z.array(TransactionSchema),
  debts: z.array(DebtSchema),
  debtEvents: z.array(DebtEventSchema),
  recurringItems: z.array(RecurringItemSchema).max(1000),
  // Added with wallets; still version 1. A backup made before wallets has neither key and restoring
  // it leaves the wallets as they are.
  wallets: z.array(WalletSchema).max(100).optional(),
  savingsMoves: z.array(SavingsMoveSchema).optional(),
  // Added with cards; still version 1. A backup made before cards has no key and restoring it
  // leaves the cards as they are.
  cards: z.array(CardSchema).max(100).optional(),
});

export type ExportBundle = z.infer<typeof BundleSchema>;

/** Checks an uploaded backup. Throws (ZodError) on any mismatch, including version ≠ 1. */
export function validateBundle(json: unknown): ExportBundle {
  return BundleSchema.parse(json);
}

// ---------------------------------------------------------------- CSV

const KIND_LABEL: Record<Txn["kind"], string> = { expense: "Chi", income: "Thu" };
const SOURCE_LABEL: Record<string, string> = {
  text: "Gõ chữ",
  receipt: "Hoá đơn",
  manual: "Nhập tay",
  recurring: "Khoản cố định",
  debt: "Sổ nợ",
  bank: "Ngân hàng",
};

/** RFC 4180 cell; a text cell that a spreadsheet would read as a formula gets a leading apostrophe. */
function cell(value: string, isText: boolean): string {
  const v = isText && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(
  txns: (Txn & { note: string; source: string })[],
  categoriesById: Record<string, { name: string }>,
): string {
  const lines = ["Ngày,Loại,Danh mục,Số tiền,Ghi chú,Nguồn"];
  for (const t of txns) {
    lines.push(
      [
        cell(t.occurredOn, false),
        cell(KIND_LABEL[t.kind], false),
        cell(categoriesById[t.categoryId]?.name ?? "Khác", true),
        cell(String(Math.round(t.amount)), false),
        cell(t.note, true),
        cell(SOURCE_LABEL[t.source] ?? t.source, true),
      ].join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

// ---------------------------------------------------------------- export / restore

export async function buildExport(supabase: Db, userId: string): Promise<ExportBundle> {
  const [profile, categories, transactions, debts, debtEvents, recurringItems, walletRows] = await Promise.all([
    supabase.from("profiles").select("monthly_budget").eq("user_id", userId).maybeSingle(),
    readAll((a, b) => supabase.from("categories").select("*").eq("user_id", userId).order("created_at").order("id").range(a, b)),
    readAll((a, b) =>
      supabase.from("transactions").select("*").eq("user_id", userId).order("occurred_on").order("created_at").order("id").range(a, b),
    ),
    readAll((a, b) => supabase.from("debts").select("*").eq("user_id", userId).order("created_at").order("id").range(a, b)),
    readAll((a, b) => supabase.from("debt_events").select("*").eq("user_id", userId).order("on_date").order("created_at").order("id").range(a, b)),
    readAll((a, b) => supabase.from("recurring_items").select("*").eq("user_id", userId).order("created_at").order("id").range(a, b)),
    readWallets(supabase, userId),
  ]);
  const cardRows = await readCards(supabase, userId);
  if (profile.error) throw new Error(`export: ${profile.error.message}`);
  // not re-validated here: an export must never fail because of an odd old row
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: { monthly_budget: profile.data?.monthly_budget ?? null },
    categories,
    transactions,
    debts,
    debtEvents,
    recurringItems,
    ...walletRows,
    ...cardRows,
  } as ExportBundle;
}

/**
 * Wallets and savings moves for the bundle. Before migration 0007 is applied the tables do not exist;
 * the export then simply has no wallets (and a restore of it leaves them alone) instead of failing.
 */
async function readWallets(
  supabase: Db,
  userId: string,
): Promise<{ wallets: Database["public"]["Tables"]["wallets"]["Row"][]; savingsMoves: Database["public"]["Tables"]["savings_moves"]["Row"][] } | Record<string, never>> {
  try {
    const [wallets, savingsMoves] = await Promise.all([
      readAll((a, b) => supabase.from("wallets").select("*").eq("user_id", userId).order("created_at").order("id").range(a, b)),
      readAll((a, b) => supabase.from("savings_moves").select("*").eq("user_id", userId).order("occurred_on").order("created_at").order("id").range(a, b)),
    ]);
    return { wallets, savingsMoves };
  } catch (e) {
    if (e instanceof Error && /schema cache|does not exist/i.test(e.message)) return {};
    throw e;
  }
}

/** Cards for the bundle; before migration 0008 the table does not exist and the bundle has no cards key. */
async function readCards(supabase: Db, userId: string): Promise<{ cards: Database["public"]["Tables"]["cards"]["Row"][] } | Record<string, never>> {
  try {
    return { cards: await readAll((a, b) => supabase.from("cards").select("*").eq("user_id", userId).order("created_at").order("id").range(a, b)) };
  } catch (e) {
    if (e instanceof Error && /schema cache|does not exist/i.test(e.message)) return {};
    throw e;
  }
}

/**
 * Replaces all of the signed-in user's data with the bundle, atomically (restore_bundle RPC):
 * original ids are kept, user_id is always the caller's. `userId` is the caller; the database
 * takes the owner from the session, never from the bundle.
 */
export async function restoreBundle(supabase: Db, userId: string, bundle: ExportBundle): Promise<void> {
  void userId;
  const valid = validateBundle(bundle);
  const { error } = await supabase.rpc("restore_bundle", { p_bundle: valid as unknown as Json });
  if (error) throw new RestoreError(error.message, error.code);
}

export class RestoreError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "RestoreError";
  }
}
