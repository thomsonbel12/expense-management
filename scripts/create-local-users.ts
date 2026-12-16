// Creates the owner and demo users idempotently. Run: npx tsx --env-file=.env.local scripts/create-local-users.ts
import { createClient } from "@supabase/supabase-js";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing env ${k}`);
  return v;
};
const admin = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

async function ensureUser(email: string, password: string): Promise<string> {
  const { data: list, error: le } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (le) throw le;
  const found = list.users.find((u) => u.email === email);
  if (found) {
    await admin.auth.admin.updateUserById(found.id, { password });
    return found.id;
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return data.user.id;
}

async function main() {
  const ownerId = await ensureUser(need("OWNER_EMAIL"), need("OWNER_PASSWORD"));
  const demoId = await ensureUser(need("DEMO_EMAIL"), need("DEMO_PASSWORD"));
  const { error } = await admin.from("profiles").update({ is_demo: true }).eq("user_id", demoId);
  if (error) throw error;
  console.log("owner", ownerId, "demo", demoId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
