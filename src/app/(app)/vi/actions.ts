"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { todayVN } from "@/lib/dates";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadWallets } from "@/lib/wallets-data";
import {
  checkSavingsMoves,
  MAX_DONG,
  moveProblem,
  savingsBalance,
  savingsCheckMessage,
  type Wallet,
} from "@/lib/wallets";

export type WalletResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";
const DELETE_FAILED = "Không xoá được, bạn thử lại nhé";
const BAD_INPUT = "Thông tin chưa đúng, bạn kiểm tra lại nhé";
const NOT_FOUND = "Không tìm thấy mục này, bạn tải lại trang nhé";
const RACE = "Số dư tiết kiệm vừa thay đổi, không làm được. Bạn tải lại trang rồi thử lại nhé";

const id = z.uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s);
const walletName = z.string().trim().min(1).max(40);
const moveAmount = z.number().int().positive().max(MAX_DONG);
const note = z.string().trim().max(300);

function fail(where: string, error: { code?: string; message: string } | null, fallback = SAVE_FAILED): WalletResult {
  if (error) console.error(where, error);
  // the database rule (savings never below zero, nothing before the opening day) tripped under us
  if (error?.code === "23514") return { ok: false, error: RACE };
  return { ok: false, error: fallback };
}

function done(): WalletResult {
  revalidatePath("/", "layout");
  return { ok: true };
}

const WalletInput = z.object({
  name: walletName,
  openingBalance: z.number().int().min(-MAX_DONG).max(MAX_DONG),
  openedOn: isoDate,
  // savings only (ignored for the account)
  goalAmount: moveAmount.nullable().optional(),
  goalDate: isoDate.nullable().optional(),
  // savings only: lãi suất %/năm in basis points; interest is then added daily (loadWallets)
  rateBp: z.number().int().min(1).max(10_000).nullable().optional(),
});
type WalletFields = z.input<typeof WalletInput>;
const NEEDS_GOAL = "Có hạn thì nhập cả số tiền mục tiêu";

/** The goal columns for a wallet of `kind`: the account never has one. */
const goalRow = (kind: string, w: z.output<typeof WalletInput>) =>
  kind === "savings"
    ? { goal_amount: w.goalAmount ?? null, goal_date: w.goalAmount ? (w.goalDate ?? null) : null, rate_bp: w.rateBp ?? null, accrued_on: w.rateBp ? todayVN() : null }
    : { goal_amount: null, goal_date: null };

// ------------------------------------------------------------------ wallets

/** The account wallet (one per person) or a savings wallet, with the balance it opens with. */
export async function createWallet(kind: "account" | "savings", input: WalletFields): Promise<WalletResult> {
  await requireUser();
  const parsed = WalletInput.safeParse(input);
  if (!z.enum(["account", "savings"]).safeParse(kind).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const w = parsed.data;
  if (kind === "savings" && w.openingBalance < 0) return { ok: false, error: "Số dư ban đầu của ví tiết kiệm không âm được" };
  if (w.openedOn > todayVN()) return { ok: false, error: "Ngày bắt đầu chưa tới" };
  if (w.goalDate && !w.goalAmount) return { ok: false, error: NEEDS_GOAL };
  try {
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("wallets").insert({ kind, name: w.name, opening_balance: w.openingBalance, opened_on: w.openedOn, ...goalRow(kind, w) });
    if (error) return fail("createWallet", error, error.code === "23505" ? "Bạn đã có ví tài khoản rồi" : SAVE_FAILED);
    return done();
  } catch (e) {
    return fail("createWallet", e as Error);
  }
}

/** Rename, or change the opening balance / date; a savings wallet keeps its moves valid. */
export async function updateWallet(walletId: string, input: WalletFields): Promise<WalletResult> {
  await requireUser();
  const parsed = WalletInput.safeParse(input);
  if (!id.safeParse(walletId).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const w = parsed.data;
  if (w.openedOn > todayVN()) return { ok: false, error: "Ngày bắt đầu chưa tới" };
  if (w.goalDate && !w.goalAmount) return { ok: false, error: NEEDS_GOAL };
  try {
    const supabase = await createServerSupabase();
    const { wallets, moves } = await loadWallets(supabase);
    const current = wallets.find((x) => x.id === walletId);
    if (!current) return { ok: false, error: NOT_FOUND };
    if (current.kind === "savings") {
      if (w.openingBalance < 0) return { ok: false, error: "Số dư ban đầu của ví tiết kiệm không âm được" };
      const next: Wallet = { ...current, openingBalance: w.openingBalance, openedOn: w.openedOn };
      const check = checkSavingsMoves(next, moves);
      if (!check.ok) return { ok: false, error: savingsCheckMessage(check, next.openedOn) };
    }
    const { data, error } = await supabase
      .from("wallets")
      .update({ name: w.name, opening_balance: w.openingBalance, opened_on: w.openedOn, ...goalRow(current.kind, w) })
      .eq("id", walletId)
      .select("id");
    if (error) return fail("updateWallet", error);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("updateWallet", e as Error);
  }
}

/** Only while the wallet has no deposit or withdrawal (there is no archive). */
export async function deleteWallet(walletId: string): Promise<WalletResult> {
  await requireUser();
  if (!id.safeParse(walletId).success) return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { count, error: ce } = await supabase.from("savings_moves").select("id", { count: "exact", head: true }).eq("wallet_id", walletId);
    if (ce) return fail("deleteWallet", ce, DELETE_FAILED);
    if ((count ?? 0) > 0) return { ok: false, error: "Ví này đã có khoản gửi hoặc rút nên chưa xoá được" };
    const { data, error } = await supabase.from("wallets").delete().eq("id", walletId).select("id");
    if (error) return fail("deleteWallet", error, DELETE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("deleteWallet", e as Error, DELETE_FAILED);
  }
}

// ------------------------------------------------------------------ moves

/**
 * "Cập nhật số dư": the person types what the savings wallet really holds today; the gap is recorded
 * today as interest (+) or an adjustment (−). Neither is income nor touches the account.
 */
export async function setSavingsBalance(walletId: string, balance: number): Promise<WalletResult> {
  await requireUser();
  if (!id.safeParse(walletId).success || !z.number().int().min(0).max(MAX_DONG).safeParse(balance).success) {
    return { ok: false, error: "Nhập số dư là số nguyên từ 0" };
  }
  try {
    const supabase = await createServerSupabase();
    const { wallets, moves } = await loadWallets(supabase);
    const wallet = wallets.find((w) => w.id === walletId && w.kind === "savings");
    if (!wallet) return { ok: false, error: NOT_FOUND };
    const gap = balance - savingsBalance(wallet, moves);
    if (gap === 0) return done();
    const { error } = await supabase
      .from("savings_moves")
      .insert({ wallet_id: walletId, direction: gap > 0 ? "interest" : "adjust", amount: Math.abs(gap), occurred_on: todayVN(), note: "Cập nhật số dư" });
    if (error) return fail("setSavingsBalance", error);
    return done();
  } catch (e) {
    return fail("setSavingsBalance", e as Error);
  }
}

const MoveInput = z.object({
  direction: z.enum(["deposit", "withdraw"]),
  amount: moveAmount,
  date: isoDate,
  note,
});
export type MoveInput = z.input<typeof MoveInput>;

/** Gửi vào (account → savings) or Rút từ (savings → account) tiết kiệm. */
export async function addMove(walletId: string, input: MoveInput): Promise<WalletResult> {
  await requireUser();
  const parsed = MoveInput.safeParse(input);
  if (!id.safeParse(walletId).success || !parsed.success) return { ok: false, error: "Nhập số tiền là số nguyên lớn hơn 0" };
  const m = parsed.data;
  try {
    const supabase = await createServerSupabase();
    const { wallets, moves } = await loadWallets(supabase);
    const wallet = wallets.find((w) => w.id === walletId && w.kind === "savings");
    if (!wallet) return { ok: false, error: NOT_FOUND };
    const problem = moveProblem(wallet, moves.filter((x) => x.walletId === walletId), { direction: m.direction, amount: m.amount, occurredOn: m.date, note: m.note }, todayVN());
    if (problem) return { ok: false, error: problem };
    const { error } = await supabase
      .from("savings_moves")
      .insert({ wallet_id: walletId, direction: m.direction, amount: m.amount, occurred_on: m.date, note: m.note });
    if (error) return fail("addMove", error);
    return done();
  } catch (e) {
    return fail("addMove", e as Error);
  }
}

/** Edits one move (its wallet stays). Every later day must still keep the wallet at or above 0. */
export async function updateMove(moveId: string, input: MoveInput): Promise<WalletResult> {
  await requireUser();
  const parsed = MoveInput.safeParse(input);
  if (!id.safeParse(moveId).success || !parsed.success) return { ok: false, error: "Nhập số tiền là số nguyên lớn hơn 0" };
  const m = parsed.data;
  try {
    const supabase = await createServerSupabase();
    const { wallets, moves } = await loadWallets(supabase);
    const existing = moves.find((x) => x.id === moveId);
    const wallet = existing && wallets.find((w) => w.id === existing.walletId);
    if (!existing || !wallet) return { ok: false, error: NOT_FOUND };
    if (existing.direction !== "deposit" && existing.direction !== "withdraw") return { ok: false, error: BAD_INPUT };
    const others = moves.filter((x) => x.walletId === wallet.id && x.id !== moveId);
    const problem = moveProblem(wallet, others, { direction: m.direction, amount: m.amount, occurredOn: m.date, note: m.note }, todayVN());
    if (problem) return { ok: false, error: problem };
    const { data, error } = await supabase
      .from("savings_moves")
      .update({ direction: m.direction, amount: m.amount, occurred_on: m.date, note: m.note })
      .eq("id", moveId)
      .select("id");
    if (error) return fail("updateMove", error);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("updateMove", e as Error);
  }
}

export async function deleteMove(moveId: string): Promise<WalletResult> {
  await requireUser();
  if (!id.safeParse(moveId).success) return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { wallets, moves } = await loadWallets(supabase);
    const existing = moves.find((x) => x.id === moveId);
    const wallet = existing && wallets.find((w) => w.id === existing.walletId);
    if (!existing || !wallet) return { ok: false, error: NOT_FOUND };
    const check = checkSavingsMoves(wallet, moves.filter((x) => x.walletId === wallet.id && x.id !== moveId));
    if (!check.ok) return { ok: false, error: savingsCheckMessage(check, wallet.openedOn) };
    const { data, error } = await supabase.from("savings_moves").delete().eq("id", moveId).select("id");
    if (error) return fail("deleteMove", error, DELETE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("deleteMove", e as Error, DELETE_FAILED);
  }
}
