"use server";

import { redirect } from "next/navigation";
import { restoreDemoPassword, signInDemoWithRecovery } from "@/lib/demo/account";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

export async function signIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Sai email hoặc mật khẩu", email };
  redirect("/");
}

export async function signInDemo(): Promise<void> {
  const email = process.env.DEMO_EMAIL!;
  const password = process.env.DEMO_PASSWORD!;
  const supabase = await createServerSupabase();
  // a visitor may have changed the demo password: put it back once and retry
  const ok = await signInDemoWithRecovery(
    () => supabase.auth.signInWithPassword({ email, password }),
    () => restoreDemoPassword(createAdminSupabase(), email, password),
  );
  if (!ok) redirect("/login?error=demo");
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase();
  // local: only this browser; a global sign-out would end every demo visitor's session
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
