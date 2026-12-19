import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { hashToken, ingestBankText } from "@/lib/bank/ingest";
import { todayVN } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// an email body with its footer; the movement is near the top
const MAX_TEXT = 4000;

/**
 * POST /api/ingest/bank, from the iPhone Shortcut set up in Cài đặt → Tự ghi từ ngân hàng.
 * Authorization: Bearer <the user's token>; body {"text": "<the notification>"} or the text itself.
 * `message` is a short Vietnamese line the Shortcut can show as a notification.
 */
export async function POST(request: NextRequest) {
  const token = /^Bearer (\S{20,200})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return NextResponse.json({ ok: false, message: "Thiếu mã" }, { status: 401 });

  const admin = createAdminSupabase();
  const { data: owner, error } = await admin.from("ingest_tokens").select("user_id").eq("token_hash", hashToken(token)).maybeSingle();
  if (error) {
    console.error("ingest token", error);
    return NextResponse.json({ ok: false, message: "Lỗi máy chủ" }, { status: 500 });
  }
  if (!owner) return NextResponse.json({ ok: false, message: "Mã không đúng hoặc đã bị thay" }, { status: 401 });

  let text = "";
  try {
    const raw = await request.text();
    text = request.headers.get("content-type")?.includes("json") ? String((JSON.parse(raw) as { text?: unknown }).text ?? "") : raw;
  } catch {
    return NextResponse.json({ ok: false, message: "Nội dung không đọc được" }, { status: 400 });
  }
  text = text.trim().slice(0, MAX_TEXT);
  if (!text) return NextResponse.json({ ok: false, message: "Nội dung trống" }, { status: 400 });

  try {
    const r = await ingestBankText(admin, owner.user_id, text, todayVN());
    if (!r.saved) {
      if (r.reason === "pending") revalidatePath("/", "layout");
      const message =
        r.reason === "duplicate" ? "Đã có khoản này, bỏ qua" : r.reason === "pending" ? (r.word ? `Có chữ “${r.word}”: chờ bạn xác nhận trong app` : "Chờ bạn xác nhận trong app") : "Không phải giao dịch, bỏ qua";
      return NextResponse.json({ ok: true, saved: false, reason: r.reason, message });
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, saved: true, message: `Đã ghi ${r.kind === "expense" ? "−" : "+"}${formatVnd(r.amount)} · ${r.category}` });
  } catch (e) {
    console.error("ingest", e);
    return NextResponse.json({ ok: false, message: "Không ghi được, thử lại sau" }, { status: 500 });
  }
}
