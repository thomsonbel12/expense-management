import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAuthorizedCron } from "@/lib/cron/auth";
import { listAllObjects, removeObjects } from "@/lib/cron/storage";
import { todayVN } from "@/lib/dates";
import type { Database, Json } from "@/lib/db/types";
import { buildDemoSeed } from "@/lib/demo/seed";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const USERS_PAGE = 1000;

async function findUserIdByEmail(admin: SupabaseClient<Database>, email: string): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: USERS_PAGE });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const found = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (found) return found.id;
    if (data.users.length < USERS_PAGE) return null;
  }
}

/**
 * GET /api/cron/reset-demo (Vercel Cron, daily 00:00 VN): puts the demo account back to
 * buildDemoSeed(today) in one database transaction, then deletes its receipt photos.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const email = process.env.DEMO_EMAIL;
    if (!email) throw new Error("DEMO_EMAIL is not set");
    const admin = createAdminSupabase();

    const userId = await findUserIdByEmail(admin, email);
    if (!userId) throw new Error("demo user not found");
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("is_demo")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw new Error(`profile: ${profileError.message}`);
    if (profile?.is_demo !== true) throw new Error("DEMO_EMAIL user is not marked is_demo");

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
