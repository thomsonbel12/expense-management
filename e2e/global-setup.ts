import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const E2E_EMAIL = "e2e@vihieuy.local";

function need(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing env ${key}`);
  return v;
}

/**
 * Prepares a dedicated test user (never the owner) with a fresh random password and no data,
 * and puts the demo account back to its seed. Credentials reach the tests via process.env only.
 */
export default async function globalSetup() {
  const admin = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  const password = randomBytes(18).toString("base64url");

  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const existing = list.users.find((u) => u.email === E2E_EMAIL);
  let userId: string;
  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.id, { password });
    if (error) throw error;
    userId = existing.id;
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email: E2E_EMAIL, password, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
  }

  // children before parents; every delete is filtered by the test user's id
  for (const table of ["savings_moves", "wallets", "transactions", "debt_events", "debts", "cards", "recurring_items", "ai_usage"] as const) {
    const { error } = await admin.from(table).delete().eq("user_id", userId);
    if (error) throw new Error(`wipe ${table}: ${error.message}`);
  }

  const base = `http://localhost:${process.env.E2E_PORT ?? "3600"}`;
  const reset = await fetch(`${base}/api/cron/reset-demo`, {
    headers: { authorization: `Bearer ${need("CRON_SECRET")}` },
  });
  if (!reset.ok) throw new Error(`reset-demo failed: ${reset.status}`);

  process.env.E2E_EMAIL = E2E_EMAIL;
  process.env.E2E_PASSWORD = password;
}
