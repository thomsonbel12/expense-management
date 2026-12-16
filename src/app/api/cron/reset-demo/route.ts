import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCron } from "@/lib/cron/auth";
import { listAllObjects, removeObjects } from "@/lib/cron/storage";
import { todayVN } from "@/lib/dates";
import type { Json } from "@/lib/db/types";
import { findDemoUserId } from "@/lib/demo/account";
import { buildDemoSeed } from "@/lib/demo/seed";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/reset-demo (Vercel Cron, daily 00:00 VN): puts the demo account back to
 * buildDemoSeed(today) in one database transaction, then deletes its receipt photos.
 * Also restores the demo password, which a visitor could have changed.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const email = process.env.DEMO_EMAIL;
    if (!email) throw new Error("DEMO_EMAIL is not set");
    const password = process.env.DEMO_PASSWORD;
    if (!password) throw new Error("DEMO_PASSWORD is not set");
    const admin = createAdminSupabase();

    const userId = await findDemoUserId(admin, email);
    // a visitor may have changed the password through the Auth API: put it back
    const { error: pwError } = await admin.auth.admin.updateUserById(userId, { password });
    if (pwError) throw new Error(`restore demo password: ${pwError.message}`);

    // Rows first: once they are gone nothing points at the photos any more.
    const { error } = await admin.rpc("reset_demo_user", {
      p_user: userId,
      p_seed: buildDemoSeed(todayVN()) as unknown as Json,
    });
    if (error) throw new Error(`reset_demo_user: ${error.message}`);

    await removeObjects(admin, "receipts", await listAllObjects(admin, "receipts", userId));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("cron reset-demo", e);
    return NextResponse.json({ error: "Reset failed" }, { status: 500 });
  }
}
