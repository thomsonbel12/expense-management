import { NextResponse, type NextRequest } from "next/server";
import { backupPath, backupsToDelete } from "@/lib/cron/backup";
import { isAuthorizedCron } from "@/lib/cron/auth";
import { listAllObjects, removeObjects } from "@/lib/cron/storage";
import { todayVN } from "@/lib/dates";
import { buildExport } from "@/lib/export";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const PAGE = 1000;

/**
 * GET /api/cron/backup (Vercel Cron, weekly): for every non-demo account, uploads
 * backups/<user_id>/<YYYY-MM-DD>.json (the same bundle as "Xuất dữ liệu") and keeps the newest 4.
 * The admin client bypasses RLS: buildExport filters every query by user_id itself.
 * One account failing does not stop the others; the response only carries counts.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let userIds: string[];
  const admin = createAdminSupabase();
  try {
    userIds = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("profiles")
        .select("user_id")
        .eq("is_demo", false)
        .order("user_id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`profiles: ${error.message}`);
      userIds.push(...(data ?? []).map((p) => p.user_id));
      if (!data || data.length < PAGE) break;
    }
  } catch (e) {
    console.error("cron backup: listing accounts", e);
    return NextResponse.json({ error: "Backup failed" }, { status: 500 });
  }

  const day = todayVN();
  let backedUp = 0;
  let failed = 0;
  for (const userId of userIds) {
    try {
      const bundle = await buildExport(admin, userId);
      const { error } = await admin.storage
        .from("backups")
        .upload(backupPath(userId, day), JSON.stringify(bundle), { contentType: "application/json", upsert: true });
      if (error) throw new Error(`upload: ${error.message}`);

      const names = (await listAllObjects(admin, "backups", userId)).map((p) => p.slice(userId.length + 1));
      await removeObjects(admin, "backups", backupsToDelete(names).map((n) => `${userId}/${n}`));
      backedUp++;
    } catch (e) {
      failed++;
      console.error(`cron backup: account ${userId}`, e);
    }
  }

  return NextResponse.json({ backedUp, failed }, { status: failed > 0 ? 500 : 200 });
}
