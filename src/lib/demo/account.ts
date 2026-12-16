import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

const USERS_PAGE = 1000;

/** The demo account's user id; throws unless the user exists and is marked is_demo. */
export async function findDemoUserId(admin: SupabaseClient<Database>, email: string): Promise<string> {
  const wanted = email.trim().toLowerCase();
  let userId: string | null = null;
  for (let page = 1; userId === null; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: USERS_PAGE });
    if (error) throw new Error(`listUsers: ${error.message}`);
    userId = data.users.find((u) => u.email?.toLowerCase() === wanted)?.id ?? null;
    if (userId === null && data.users.length < USERS_PAGE) throw new Error("demo user not found");
  }
  const { data: profile, error } = await admin.from("profiles").select("is_demo").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`profile: ${error.message}`);
  if (profile?.is_demo !== true) throw new Error("DEMO_EMAIL user is not marked is_demo");
  return userId;
}

/**
 * Puts the demo password back. A visitor holding the demo session can change it through
 * the Auth API; this undoes that (daily reset, and when "Dùng thử" fails to sign in).
 */
export async function restoreDemoPassword(admin: SupabaseClient<Database>, email: string, password: string): Promise<void> {
  const userId = await findDemoUserId(admin, email);
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(`restore demo password: ${error.message}`);
}

/** Signs in; on failure restores the demo password once and retries once. */
export async function signInDemoWithRecovery(
  signIn: () => Promise<{ error: unknown }>,
  restorePassword: () => Promise<void>,
): Promise<boolean> {
  if (!(await signIn()).error) return true;
  try {
    await restorePassword();
  } catch (e) {
    console.error("restore demo password", e);
    return false;
  }
  return !(await signIn()).error;
}
