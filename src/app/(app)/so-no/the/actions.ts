"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/db/types";
import { DebtError, snapshot } from "@/lib/debt/debt";
import { interestCategoryIds, loadDebts, type StoredDebt } from "@/lib/debt/loadDebts";
import { assertNotAfterToday, EntryError, normalizePerson, planCardPayment } from "@/lib/entries/commit";
import { cardSummaries } from "@/lib/cards";
import { loadCards } from "@/lib/cards-data";
import { todayVN } from "@/lib/dates";
import { historyGroups, planRewrite } from "@/lib/entries/rewrite";
import { writeRewrite } from "@/lib/debt/write-rewrite";

type Db = SupabaseClient<Database>;
export type CardResult = { ok: true } | { ok: false; error: string; owed?: number };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";
const BAD_INPUT = "Thông tin chưa đúng, bạn kiểm tra lại nhé";
const NOT_FOUND = "Không tìm thấy thẻ này";
const DUPLICATE = "Đã có thẻ tên này";

const id = z.uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s);
const money = z.number().int().positive().max(1_000_000_000_000);
const note = z.string().max(300);

const CardInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  dueDay: z.number().int().min(1).max(31).nullable(),
  lateRatePercent: z.number().min(0).max(100),
});
export type CardInput = z.input<typeof CardInputSchema>;

function isDuplicate(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

/** Open borrowed debts with no card whose person matches the card's name (case and accents ignored). */
function attachableDebts(debts: StoredDebt[], cardName: string, today: string): StoredDebt[] {
  const key = normalizePerson(cardName);
  return debts.filter(
    (d) =>
      d.direction === "borrowed" &&
      d.cardId === null &&
      normalizePerson(d.person) === key &&
      snapshot(d.terms, d.events, today).status === "open",
  );
}

function planError(e: unknown): CardResult {
  if (e instanceof DebtError) return { ok: false, error: e.message, ...(e.owed !== undefined ? { owed: e.owed } : {}) };
  if (e instanceof EntryError) return { ok: false, error: e.message };
  console.error("card action", e);
  return { ok: false, error: SAVE_FAILED };
}

async function findCard(supabase: Db, cardId: string) {
  return (await loadCards(supabase)).find((c) => c.id === cardId) ?? null;
}

/** Thêm thẻ. `attachable` is how many open "Đi mượn" debts carry the same name (the attach prompt). */
export async function createCard(input: CardInput): Promise<{ ok: true; id: string; attachable: number } | { ok: false; error: string }> {
  await requireUser();
  const parsed = CardInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("cards")
    .insert({ name: v.name, due_day: v.dueDay, late_rate_bp: Math.round(v.lateRatePercent * 100) })
    .select("id")
    .single();
  if (isDuplicate(error)) return { ok: false, error: DUPLICATE };
  if (error || !data) {
    console.error("createCard", error);
    return { ok: false, error: SAVE_FAILED };
  }
  let attachable = 0;
  try {
    attachable = attachableDebts(await loadDebts(supabase), v.name, todayVN()).length;
  } catch (e) {
    // the card is saved; without the count the attach prompt just does not show
    console.error("createCard attachable", e);
  }
  revalidatePath("/", "layout");
  return { ok: true, id: data.id, attachable };
}

/** "Gắn {n} khoản nợ {tên} đang có vào thẻ này?" → yes. Only card_id is set, never purchase_transaction_id. */
export async function attachDebts(cardId: string): Promise<CardResult> {
  await requireUser();
  if (!id.safeParse(cardId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await createServerSupabase();
  try {
    const card = await findCard(supabase, cardId);
    if (!card) return { ok: false, error: NOT_FOUND };
    const ids = attachableDebts(await loadDebts(supabase), card.name, todayVN()).map((d) => d.id);
    if (ids.length === 0) return { ok: true };
    const { error } = await supabase.from("debts").update({ card_id: cardId }).in("id", ids).is("card_id", null);
    if (error) {
      console.error("attachDebts", error);
      return { ok: false, error: SAVE_FAILED };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return planError(e);
  }
}

/** Sửa thẻ. A new name is also written to the person of every debt on the card. */
export async function updateCard(cardId: string, input: CardInput): Promise<CardResult> {
  await requireUser();
  const parsed = CardInputSchema.safeParse(input);
  if (!id.safeParse(cardId).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("cards")
    .update({ name: v.name, due_day: v.dueDay, late_rate_bp: Math.round(v.lateRatePercent * 100) })
    .eq("id", cardId)
    .select("id");
  if (isDuplicate(error)) return { ok: false, error: DUPLICATE };
  if (error || data.length === 0) {
    if (error) console.error("updateCard", error);
    return { ok: false, error: error ? SAVE_FAILED : NOT_FOUND };
  }
  const { error: personError } = await supabase.from("debts").update({ person: v.name }).eq("card_id", cardId);
  if (personError) console.error("updateCard person", personError);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Xoá thẻ: only once nothing is owed; its debts (all paid) go back to "Đi mượn". */
export async function deleteCard(cardId: string): Promise<CardResult> {
  await requireUser();
  if (!id.safeParse(cardId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await createServerSupabase();
  try {
    const [card, debts] = await Promise.all([findCard(supabase, cardId), loadDebts(supabase)]);
    if (!card) return { ok: false, error: NOT_FOUND };
    const [summary] = cardSummaries([card], debts, todayVN());
    if (summary.owed > 0) return { ok: false, error: "Thẻ còn nợ, trả hết trước khi xoá" };
    const { error: detachError } = await supabase.from("debts").update({ card_id: null }).eq("card_id", cardId);
    if (detachError) {
      console.error("deleteCard detach", detachError);
      return { ok: false, error: "Không xoá được, bạn thử lại nhé" };
    }
    const { error } = await supabase.from("cards").delete().eq("id", cardId);
    if (error) {
      console.error("deleteCard", error);
      return { ok: false, error: "Không xoá được, bạn thử lại nhé" };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return planError(e);
  }
}

/** Trả thẻ: one payment over the card's debts, oldest first. */
export async function payCard(cardId: string, amountVnd: number, date: string, noteText: string): Promise<CardResult> {
  await requireUser();
  const parsed = z.object({ cardId: id, amountVnd: money, date: isoDate, noteText: note }).safeParse({ cardId, amountVnd, date, noteText });
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  try {
    assertNotAfterToday(v.date, todayVN());
    const [card, debts, cats] = await Promise.all([findCard(supabase, v.cardId), loadDebts(supabase), interestCategoryIds(supabase)]);
    if (!card) return { ok: false, error: NOT_FOUND };
    const plan = planCardPayment(
      card,
      debts.filter((d) => d.cardId === card.id),
      v.amountVnd,
      v.date,
      v.noteText,
      cats,
    );
    const { error } = await supabase.rpc("commit_entry", { p_plan: plan.inserts as unknown as Json });
    if (error) {
      console.error("payCard commit_entry", error);
      return { ok: false, error: SAVE_FAILED };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return planError(e);
  }
}

const EventPatchSchema = z.object({ amount: money, date: isoDate, note }).nullable();

/**
 * Sửa or xoá (patch null) one Trả thẻ, named by any of its events. Later payments on the card are
 * spread again, oldest first; one that no longer fits is refused and nothing changes.
 */
export async function editCardPayment(
  cardId: string,
  eventId: string,
  patch: { amount: number; date: string; note: string } | null,
): Promise<CardResult> {
  await requireUser();
  const parsed = EventPatchSchema.safeParse(patch);
  if (!id.safeParse(cardId).success || !id.safeParse(eventId).success || !parsed.success) return { ok: false, error: BAD_INPUT };
  const supabase = await createServerSupabase();
  try {
    if (parsed.data) assertNotAfterToday(parsed.data.date, todayVN());
    const [card, debts, cats] = await Promise.all([findCard(supabase, cardId), loadDebts(supabase), interestCategoryIds(supabase)]);
    if (!card) return { ok: false, error: NOT_FOUND };
    const own = debts.filter((d) => d.cardId === card.id);
    const res = await writeRewrite(supabase, planRewrite(own, historyGroups(own, true), eventId, parsed.data && { ...parsed.data, cash: false }, card.name, cats));
    if (res.ok) revalidatePath("/", "layout");
    return res;
  } catch (e) {
    return planError(e);
  }
}

/** Thêm món nợ thẻ: an item on the card with no expense behind it (a charge made before the app, a fee…). */
export async function addCardItem(cardId: string, amountVnd: number, date: string, noteText: string): Promise<CardResult> {
  await requireUser();
  const parsed = z.object({ cardId: id, amountVnd: money, date: isoDate, noteText: note }).safeParse({ cardId, amountVnd, date, noteText });
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const supabase = await createServerSupabase();
  try {
    assertNotAfterToday(v.date, todayVN());
    const card = await findCard(supabase, v.cardId);
    if (!card) return { ok: false, error: NOT_FOUND };
    const debts = [{ direction: "borrowed", person: card.name.trim(), principal: v.amountVnd, rate_bp: 0, start_date: v.date, note: v.noteText.trim(), card_id: card.id, cash: false }];
    const { error } = await supabase.rpc("commit_entry", { p_plan: { debts } as unknown as Json });
    if (error) {
      console.error("addCardItem", error);
      return { ok: false, error: SAVE_FAILED };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return planError(e);
  }
}
