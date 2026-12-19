"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/db/types";
import { DebtError } from "@/lib/debt/debt";
import { editableWithEvents } from "@/lib/debt/editable";
import { interestCategoryIds, loadDebts, type StoredDebt } from "@/lib/debt/loadDebts";
import { assertNotAfterToday, EntryError, planCommit, planWaiver, type CommitPlan } from "@/lib/entries/commit";
import { historyGroups, planRewrite } from "@/lib/entries/rewrite";
import { writeRewrite } from "@/lib/debt/write-rewrite";
import { todayVN } from "@/lib/dates";

type Db = SupabaseClient<Database>;
export type DebtResult = { ok: true } | { ok: false; error: string; owed?: number };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";
const BAD_INPUT = "Thông tin chưa đúng, bạn kiểm tra lại nhé";
const NOT_FOUND = "Không tìm thấy khoản nợ này";

const id = z.uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s);
const money = z.number().int().positive().max(1_000_000_000_000);
const waiveMoney = z.number().int().min(0).max(1_000_000_000_000);
const note = z.string().max(300);

async function findDebt(supabase: Db, debtId: string): Promise<StoredDebt | null> {
  return (await loadDebts(supabase)).find((d) => d.id === debtId) ?? null;
}

function planError(e: unknown): DebtResult {
  if (e instanceof DebtError) return { ok: false, error: e.message, ...(e.owed !== undefined ? { owed: e.owed } : {}) };
  if (e instanceof EntryError) return { ok: false, error: e.message };
  console.error("debt action", e);
  return { ok: false, error: SAVE_FAILED };
}

async function commit(supabase: Db, plan: CommitPlan): Promise<DebtResult> {
  const { error } = await supabase.rpc("commit_entry", { p_plan: plan.inserts as unknown as Json });
  if (error) {
    console.error("commit_entry", error);
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Ghi trả nợ on one specific debt: same planning path as a typed "Tuấn trả 500k", narrowed to this debt. */
export async function recordPayment(debtId: string, amountVnd: number, date: string, noteText: string, cash = false): Promise<DebtResult> {
  await requireUser();
  const parsed = z
    .object({ debtId: id, amountVnd: money, date: isoDate, noteText: note, cash: z.boolean() })
    .safeParse({ debtId, amountVnd, date, noteText, cash });
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  try {
    assertNotAfterToday(v.date, todayVN());
    const debt = await findDebt(supabase, v.debtId);
    if (!debt) return { ok: false, error: NOT_FOUND };
    const plan = planCommit(
      { type: "debt_payment", direction: debt.direction, person: debt.person, amount: v.amountVnd, date: v.date, note: v.noteText, cash: v.cash },
      [debt],
      await interestCategoryIds(supabase),
    );
    return await commit(supabase, plan);
  } catch (e) {
    return planError(e);
  }
}

/** Bỏ lãi / bỏ gốc: an adjustment event, never a transaction. */
export async function waive(
  debtId: string,
  amounts: { interest: number; principal: number },
  date: string,
  noteText: string,
): Promise<DebtResult> {
  await requireUser();
  const parsed = z
    .object({ debtId: id, amounts: z.object({ interest: waiveMoney, principal: waiveMoney }), date: isoDate, noteText: note })
    .safeParse({ debtId, amounts, date, noteText });
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  try {
    assertNotAfterToday(v.date, todayVN());
    const debt = await findDebt(supabase, v.debtId);
    if (!debt) return { ok: false, error: NOT_FOUND };
    return await commit(supabase, planWaiver(debt, v.date, v.amounts, v.noteText));
  } catch (e) {
    return planError(e);
  }
}

const EventPatchSchema = z.object({ amount: money, date: isoDate, note, cash: z.boolean() }).nullable();
export type EventPatch = z.input<typeof EventPatchSchema>;

/**
 * Sửa or xoá (patch null) any entry in a debt's history. Later entries are planned again so their
 * interest split stays right; an entry that no longer fits is refused and nothing changes.
 */
export async function editEvent(debtId: string, eventId: string, patch: EventPatch): Promise<DebtResult> {
  await requireUser();
  const parsed = EventPatchSchema.safeParse(patch);
  if (!id.safeParse(debtId).success || !id.safeParse(eventId).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const supabase = await createServerSupabase();
  try {
    if (parsed.data) assertNotAfterToday(parsed.data.date, todayVN());
    const debt = await findDebt(supabase, debtId);
    if (!debt) return { ok: false, error: NOT_FOUND };
    const plan = planRewrite([debt], historyGroups([debt], false), eventId, parsed.data, debt.person, await interestCategoryIds(supabase));
    const res = await writeRewrite(supabase, plan);
    if (res.ok) revalidatePath("/", "layout");
    return res;
  } catch (e) {
    return planError(e);
  }
}

const DebtPatchSchema = z.object({
  person: z.string().trim().min(1).max(60),
  principal: money,
  ratePercent: z.number().min(0).max(100),
  startDate: isoDate,
  note,
  cash: z.boolean(),
  dueDate: isoDate.nullable().optional(),
});
export type DebtPatch = z.input<typeof DebtPatchSchema>;

/** Sửa điều khoản. */
export async function editDebt(debtId: string, patch: DebtPatch): Promise<DebtResult> {
  await requireUser();
  const parsed = DebtPatchSchema.safeParse(patch);
  if (!id.safeParse(debtId).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const p = parsed.data;
  const supabase = await createServerSupabase();
  try {
    const debt = await findDebt(supabase, debtId);
    if (!debt) return { ok: false, error: NOT_FOUND };
    if (debt.held && p.ratePercent > 0) return { ok: false, error: "Tiền giữ hộ không tính lãi" };
    const rateBp = Math.round(p.ratePercent * 100);
    const edit = editableWithEvents(debt, { principal: p.principal, rateBp, startDate: p.startDate });
    if (edit) return { ok: false, error: edit };
    const { data, error } = await supabase
      .from("debts")
      .update({
        person: p.person,
        principal: p.principal,
        rate_bp: rateBp,
        start_date: p.startDate,
        note: p.note.trim(),
        cash: p.cash,
        due_date: p.dueDate === undefined ? debt.dueDate : p.dueDate,
      })
      .eq("id", debtId)
      .select("id");
    if (error || data.length === 0) {
      if (error) console.error("editDebt", error);
      return { ok: false, error: SAVE_FAILED };
    }
    // a card purchase: its expense follows the debt
    if (debt.purchaseTransactionId) {
      const { error: txnError } = await supabase
        .from("transactions")
        .update({ amount: p.principal, occurred_on: p.startDate, note: p.note.trim() })
        .eq("id", debt.purchaseTransactionId);
      if (txnError) console.error("editDebt purchase", txnError);
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return planError(e);
  }
}

/** Xoá cả khoản nợ: events and their interest transactions cascade. */
export async function deleteDebt(debtId: string): Promise<DebtResult> {
  await requireUser();
  if (!id.safeParse(debtId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("debts").delete().eq("id", debtId).select("id");
  if (error || data.length === 0) {
    if (error) console.error("deleteDebt", error);
    return { ok: false, error: "Không xoá được, bạn thử lại nhé" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
