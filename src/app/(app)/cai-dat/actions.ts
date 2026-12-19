"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { assertAllowed, DemoForbiddenError } from "@/lib/auth/demo";
import { hashToken, newToken } from "@/lib/bank/ingest";
import { parseSkipWords } from "@/lib/bank/notification";
import { MAX_RESTORE_BYTES, RestoreError, restoreBundle, validateBundle } from "@/lib/export";
import { RESTORE_TOO_BIG } from "@/lib/restore-limit";
import { parseVndAmount } from "@/lib/money";
import { isValidLook } from "@/lib/category-look";
import { createServerSupabase } from "@/lib/supabase/server";

export type SettingsResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Không lưu được, bạn thử lại nhé";
const DELETE_FAILED = "Không xoá được, bạn thử lại nhé";
const BAD_INPUT = "Thông tin chưa đúng, bạn kiểm tra lại nhé";
const CATEGORY_IN_USE = "Danh mục đang có giao dịch";
const DUPLICATE_NAME = "Đã có danh mục tên này";
const NOT_FOUND = "Không tìm thấy mục này, bạn tải lại trang nhé";

const id = z.uuid();
const kind = z.enum(["expense", "income"]);
const categoryName = z.string().trim().min(1).max(40);
// "<glyph>:<pigment>" from the picker (lib/category-look)
const look = z.string().max(32).refine(isValidLook);

type PgError = { code?: string; message: string } | null;

function fail(where: string, error: PgError, fallback = SAVE_FAILED): SettingsResult {
  if (error) console.error(where, error);
  return { ok: false, error: fallback };
}

function done(): SettingsResult {
  revalidatePath("/", "layout");
  return { ok: true };
}

// ------------------------------------------------------------------ budget

/** Ngân sách tháng: empty input clears it; "8tr", "8.000.000" both work. */
export async function saveBudget(input: string): Promise<SettingsResult> {
  const user = await requireUser();
  const raw = typeof input === "string" ? input.trim() : "";
  let budget: number | null = null;
  if (raw !== "") {
    budget = parseVndAmount(raw);
    if (budget === null || budget > 1_000_000_000_000) return { ok: false, error: "Nhập số tiền, ví dụ 8tr hoặc 8.000.000" };
  }
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("profiles").update({ monthly_budget: budget }).eq("user_id", user.id).select("user_id");
    if (error || data.length === 0) return fail("saveBudget", error);
    return done();
  } catch (e) {
    return fail("saveBudget", e as Error);
  }
}

// ------------------------------------------------------------------ categories

export async function addCategory(name: string, categoryKind: "expense" | "income", icon = ""): Promise<SettingsResult> {
  await requireUser();
  if (!look.safeParse(icon).success) return { ok: false, error: BAD_INPUT };
  const parsed = z.object({ name: categoryName, kind }).safeParse({ name, kind: categoryKind });
  if (!parsed.success) return { ok: false, error: "Nhập tên danh mục" };
  try {
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("categories").insert({ name: parsed.data.name, kind: parsed.data.kind, icon });
    if (error) return fail("addCategory", error, error.code === "23505" ? DUPLICATE_NAME : SAVE_FAILED);
    return done();
  } catch (e) {
    return fail("addCategory", e as Error);
  }
}

/**
 * Every category can be renamed, system ones included. `budgetInput` (expense categories) sets its
 * Ngân sách/tháng: empty clears it, "3tr" or "3.000.000" both work; undefined leaves it as it is.
 */
export async function renameCategory(categoryId: string, name: string, budgetInput?: string, icon?: string): Promise<SettingsResult> {
  await requireUser();
  if (icon !== undefined && !look.safeParse(icon).success) return { ok: false, error: BAD_INPUT };
  const parsed = z.object({ categoryId: id, name: categoryName }).safeParse({ categoryId, name });
  if (!parsed.success) return { ok: false, error: "Nhập tên danh mục" };
  let budget: number | null | undefined;
  if (typeof budgetInput === "string") {
    budget = budgetInput.trim() === "" ? null : parseVndAmount(budgetInput.trim());
    if (budget === null && budgetInput.trim() !== "") return { ok: false, error: "Nhập số tiền, ví dụ 3tr hoặc 3.000.000" };
    if (budget !== null && budget > 1_000_000_000_000) return { ok: false, error: "Số tiền quá lớn" };
  }
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("categories")
      .update({ name: parsed.data.name, ...(budget !== undefined ? { monthly_budget: budget } : {}), ...(icon !== undefined ? { icon } : {}) })
      .eq("id", parsed.data.categoryId)
      .select("id");
    if (error) return fail("renameCategory", error, error.code === "23505" ? DUPLICATE_NAME : SAVE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("renameCategory", e as Error);
  }
}

/** Custom categories only, and only while no transaction or recurring item uses them. */
export async function deleteCategory(categoryId: string): Promise<SettingsResult> {
  await requireUser();
  if (!id.safeParse(categoryId).success) return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { data: cat, error: ce } = await supabase.from("categories").select("id, system_key").eq("id", categoryId).maybeSingle();
    if (ce) return fail("deleteCategory", ce, DELETE_FAILED);
    if (!cat) return { ok: false, error: NOT_FOUND };
    if (cat.system_key) return { ok: false, error: "Danh mục có sẵn chỉ đổi tên được, không xoá được" };

    const [txns, recurring] = await Promise.all([
      supabase.from("transactions").select("id", { count: "exact", head: true }).eq("category_id", categoryId),
      supabase.from("recurring_items").select("id", { count: "exact", head: true }).eq("category_id", categoryId),
    ]);
    if (txns.error || recurring.error) return fail("deleteCategory", txns.error ?? recurring.error, DELETE_FAILED);
    if ((txns.count ?? 0) > 0 || (recurring.count ?? 0) > 0) return { ok: false, error: CATEGORY_IN_USE };

    const { data, error } = await supabase.from("categories").delete().eq("id", categoryId).select("id");
    // a row added between the check and the delete still trips the foreign key
    if (error) return fail("deleteCategory", error, error.code === "23503" ? CATEGORY_IN_USE : DELETE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("deleteCategory", e as Error, DELETE_FAILED);
  }
}

// ------------------------------------------------------------------ recurring items

const RecurringSchema = z.object({
  id: id.nullable(),
  kind,
  categoryId: id,
  amount: z.string().max(40),
  dayOfMonth: z.number().int().min(1).max(31),
  note: z.string().trim().max(120),
});
export type RecurringInput = z.input<typeof RecurringSchema>;

/** Add (id null) or edit a khoản cố định. */
export async function saveRecurring(input: RecurringInput): Promise<SettingsResult> {
  await requireUser();
  const parsed = RecurringSchema.safeParse(input);
  if (!parsed.success) {
    const dayBad = parsed.error.issues.some((i) => i.path[0] === "dayOfMonth");
    return { ok: false, error: dayBad ? "Ngày trong tháng phải từ 1 đến 31" : BAD_INPUT };
  }
  const v = parsed.data;
  const amount = parseVndAmount(v.amount);
  if (amount === null || amount > 1_000_000_000_000) return { ok: false, error: "Nhập số tiền, ví dụ 3tr5 hoặc 200k" };
  const row = { kind: v.kind, category_id: v.categoryId, amount, day_of_month: v.dayOfMonth, note: v.note };
  try {
    const supabase = await createServerSupabase();
    const { data, error } = v.id
      ? await supabase.from("recurring_items").update(row).eq("id", v.id).select("id")
      : await supabase.from("recurring_items").insert(row).select("id");
    // 23503: the category is gone or has the other kind
    if (error) return fail("saveRecurring", error, error.code === "23503" ? "Chọn lại danh mục nhé" : SAVE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("saveRecurring", e as Error);
  }
}

export async function setRecurringActive(itemId: string, active: boolean): Promise<SettingsResult> {
  await requireUser();
  if (!id.safeParse(itemId).success || typeof active !== "boolean") return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("recurring_items").update({ active }).eq("id", itemId).select("id");
    if (error) return fail("setRecurringActive", error);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("setRecurringActive", e as Error);
  }
}

/** Past transactions logged from it stay; only their link is cleared. */
export async function deleteRecurring(itemId: string): Promise<SettingsResult> {
  await requireUser();
  if (!id.safeParse(itemId).success) return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("recurring_items").delete().eq("id", itemId).select("id");
    if (error) return fail("deleteRecurring", error, DELETE_FAILED);
    if (data.length === 0) return { ok: false, error: NOT_FOUND };
    return done();
  } catch (e) {
    return fail("deleteRecurring", e as Error, DELETE_FAILED);
  }
}

// ------------------------------------------------------------------ restore

const RESTORE_BAD_FILE = "File này không phải bản sao lưu của Ví Hiểu Ý";

/** Khôi phục từ file JSON: replaces every row of the signed-in owner, atomically. Demo is refused. */
export async function restoreFromFile(formData: FormData): Promise<SettingsResult> {
  let user;
  try {
    user = await requireUser({ forbidDemo: true });
  } catch (e) {
    if (e instanceof DemoForbiddenError) return { ok: false, error: e.message };
    throw e; // redirect to /login
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Chọn một file JSON đã xuất từ Ví Hiểu Ý" };
  if (file.size > MAX_RESTORE_BYTES) return { ok: false, error: RESTORE_TOO_BIG };

  let bundle;
  try {
    bundle = validateBundle(JSON.parse(await file.text()));
  } catch {
    return { ok: false, error: RESTORE_BAD_FILE };
  }
  try {
    const supabase = await createServerSupabase();
    await restoreBundle(supabase, user.id, bundle);
    return done();
  } catch (e) {
    console.error("restoreFromFile", e);
    if (e instanceof RestoreError && (e.code === "23503" || e.code === "23505" || e.code === "23514" || e.code === "22023")) {
      return { ok: false, error: `${RESTORE_BAD_FILE} hoặc dữ liệu trong file bị lỗi. Dữ liệu hiện tại vẫn giữ nguyên.` };
    }
    return { ok: false, error: "Không khôi phục được, dữ liệu hiện tại vẫn giữ nguyên. Bạn thử lại nhé" };
  }
}

// ------------------------------------------------------------------ bank notifications

/**
 * Makes (or replaces) the token the iPhone Shortcut sends to /api/ingest/bank. Only its hash is
 * stored, so the token is returned this once; making a new one cuts the old Shortcut off.
 */
export async function createIngestToken(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const user = await requireUser();
  try {
    assertAllowed(user, { forbidDemo: true });
    const token = newToken();
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("ingest_tokens").upsert({ user_id: user.id, token_hash: hashToken(token), created_at: new Date().toISOString() });
    if (error) {
      console.error("createIngestToken", error);
      return { ok: false, error: SAVE_FAILED };
    }
    revalidatePath("/cai-dat");
    return { ok: true, token };
  } catch (e) {
    if (e instanceof DemoForbiddenError) return { ok: false, error: e.message };
    console.error("createIngestToken", e);
    return { ok: false, error: SAVE_FAILED };
  }
}

/** Turns bank recording off: the Shortcut's token stops working. */
export async function removeIngestToken(): Promise<SettingsResult> {
  const user = await requireUser();
  try {
    const supabase = await createServerSupabase();
    const { error } = await supabase.from("ingest_tokens").delete().eq("user_id", user.id);
    if (error) return fail("removeIngestToken", error);
    revalidatePath("/cai-dat");
    return { ok: true };
  } catch (e) {
    return fail("removeIngestToken", e as Error);
  }
}

/** "Chuyển nội bộ": words that make the Shortcut's notice a transfer between own accounts (skipped). */
/** "Luôn chờ xác nhận": every bank notice waits for the user instead of being recorded. */
export async function saveIngestReviewAll(on: boolean): Promise<SettingsResult> {
  const user = await requireUser();
  if (typeof on !== "boolean") return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("profiles").update({ ingest_review_all: on }).eq("user_id", user.id).select("user_id");
    if (error || data.length === 0) return fail("saveIngestReviewAll", error);
    return done();
  } catch (e) {
    return fail("saveIngestReviewAll", e as Error);
  }
}

export async function saveIngestSkipWords(input: string): Promise<SettingsResult> {
  const user = await requireUser();
  if (typeof input !== "string" || input.length > 2000) return { ok: false, error: BAD_INPUT };
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("profiles")
      .update({ ingest_skip_words: parseSkipWords(input) })
      .eq("user_id", user.id)
      .select("user_id");
    if (error || data.length === 0) return fail("saveIngestSkipWords", error);
    return done();
  } catch (e) {
    return fail("saveIngestSkipWords", e as Error);
  }
}
