"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { addMove } from "./vi/actions";
import { bankContent } from "@/lib/bank/notification";

/** Chờ xác nhận: a bank notice that mentioned a skip word, waiting for the user's call. */
type Result = { ok: true } | { ok: false; error: string };

const id = z.uuid();
const GONE = "Khoản này đã được xử lý, bạn tải lại trang nhé";
const FAILED = "Không lưu được, bạn thử lại nhé";

async function load(pendingId: string) {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("bank_pending").select("id, kind, amount, occurred_on, note").eq("id", pendingId).maybeSingle();
  if (error) throw error;
  // rows held before notes were read plainly still carry the whole notice
  return { supabase, pending: data && { ...data, note: bankContent(data.note) ?? data.note } };
}

async function remove(supabase: Awaited<ReturnType<typeof createServerSupabase>>, pendingId: string): Promise<Result> {
  const { error } = await supabase.from("bank_pending").delete().eq("id", pendingId);
  if (error) {
    console.error("bank_pending delete", error);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** It was a real income or spend: record it in `categoryId` (same kind). */
export async function confirmPending(pendingId: string, categoryId: string): Promise<Result> {
  await requireUser();
  if (!id.safeParse(pendingId).success || !id.safeParse(categoryId).success) return { ok: false, error: FAILED };
  try {
    const { supabase, pending } = await load(pendingId);
    if (!pending) return { ok: false, error: GONE };
    const { data: cat } = await supabase.from("categories").select("id").eq("id", categoryId).eq("kind", pending.kind).maybeSingle();
    if (!cat) return { ok: false, error: "Nhóm này không còn, bạn tải lại trang nhé" };
    const { error } = await supabase.from("transactions").insert({
      kind: pending.kind,
      category_id: categoryId,
      amount: pending.amount,
      occurred_on: pending.occurred_on,
      note: pending.note,
      source: "bank",
    });
    if (error) {
      console.error("confirmPending", error);
      return { ok: false, error: FAILED };
    }
    return remove(supabase, pendingId);
  } catch (e) {
    console.error("confirmPending", e);
    return { ok: false, error: FAILED };
  }
}

/** It was money to (spend side) or from (income side) a savings wallet: record a Gửi vào / Rút từ. */
export async function pendingToSavings(pendingId: string, walletId: string): Promise<Result> {
  await requireUser();
  if (!id.safeParse(pendingId).success || !id.safeParse(walletId).success) return { ok: false, error: FAILED };
  try {
    const { supabase, pending } = await load(pendingId);
    if (!pending) return { ok: false, error: GONE };
    const moved = await addMove(walletId, {
      direction: pending.kind === "expense" ? "deposit" : "withdraw",
      amount: pending.amount,
      date: pending.occurred_on,
      note: pending.note.slice(0, 300),
    });
    if (!moved.ok) return moved;
    return remove(supabase, pendingId);
  } catch (e) {
    console.error("pendingToSavings", e);
    return { ok: false, error: FAILED };
  }
}

/** Not income, not spending (a top-up between your own accounts): drop it. */
export async function dismissPending(pendingId: string): Promise<Result> {
  await requireUser();
  if (!id.safeParse(pendingId).success) return { ok: false, error: FAILED };
  try {
    return remove(await createServerSupabase(), pendingId);
  } catch (e) {
    console.error("dismissPending", e);
    return { ok: false, error: FAILED };
  }
}
