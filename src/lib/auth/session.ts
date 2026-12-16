import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { assertAllowed } from "./demo";

export type SessionUser = { id: string; isDemo: boolean };

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_demo")
    .eq("user_id", data.user.id)
    .maybeSingle();
  return { id: data.user.id, isDemo: profile?.is_demo ?? false };
}

export async function requireUser(
  opts: { forbidDemo?: boolean } = {},
): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  assertAllowed(user, opts);
  return user;
}
