import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { demoSessionId } from "@/lib/auth/demo";
import { todayVN } from "@/lib/dates";

export class QuotaExceededError extends Error {
  constructor() {
    super("Bạn đã dùng hết lượt AI hôm nay");
    this.name = "QuotaExceededError";
  }
}

export type QuotaDeps = {
  supabase?: Pick<SupabaseClient, "rpc">;
  demoSessionId?: () => Promise<string>;
  today?: () => string;
};

/**
 * Consumes one AI call. Limits live in the DB (user 100, demo 300,
 * demo-session 15); the bucket comes from the session user, never the client.
 * Demo users must pass both the shared and the per-browser bucket.
 */
export async function consumeQuota(
  user: { id: string; isDemo: boolean },
  deps: QuotaDeps = {},
): Promise<void> {
  const supabase = deps.supabase ?? (await createServerSupabase());
  const day = (deps.today ?? todayVN)();
  const buckets = user.isDemo
    ? ["demo", `demo-session:${await (deps.demoSessionId ?? demoSessionId)()}`]
    : ["user"];
  for (const bucket of buckets) {
    const { data, error } = await supabase.rpc("consume_ai_quota", {
      p_bucket: bucket,
      p_day: day,
    });
    if (error) throw new Error(`consume_ai_quota failed: ${error.message}`);
    if (data !== true) throw new QuotaExceededError();
  }
}
