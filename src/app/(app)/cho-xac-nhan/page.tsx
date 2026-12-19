import { bankContent } from "@/lib/bank/notification";
import Link from "next/link";
import PendingBanner from "@/components/PendingBanner";
import ScreenHeader from "@/components/ui/ScreenHeader";
import type { CategoryOption } from "@/components/ConfirmCard";
import { requireUser } from "@/lib/auth/session";
import type { TxnKind } from "@/lib/entries/commit";
import { createServerSupabase } from "@/lib/supabase/server";

/** Chờ xác nhận: bank notices with a skip word (MoMo, tiết kiệm…), each waiting for a category, a savings wallet or Bỏ qua. */
export default async function Page() {
  await requireUser();
  const supabase = await createServerSupabase();
  const [pending, cats, wallets] = await Promise.all([
    supabase.from("bank_pending").select("id, kind, amount, occurred_on, note, word").order("created_at", { ascending: false }).limit(50),
    supabase.from("categories").select("id, name, kind, system_key, icon").order("created_at"),
    supabase.from("wallets").select("id, name").eq("kind", "savings").order("created_at"),
  ]);
  for (const r of [pending, cats, wallets]) if (r.error) throw new Error(`cho-xac-nhan: ${r.error.message}`);

  const categories: CategoryOption[] = (cats.data ?? [])
    // interest on a debt is written by Sổ nợ, never picked by hand
    .filter((c) => c.system_key !== "lai_cho_muon" && c.system_key !== "lai_di_vay")
    .map((c) => ({ id: c.id, name: c.name, kind: c.kind as TxnKind, systemKey: c.system_key, icon: c.icon }));
  const items = (pending.data ?? []).map((p) => ({ id: p.id, kind: p.kind as "income" | "expense", amount: p.amount, occurredOn: p.occurred_on, note: bankContent(p.note) ?? p.note, word: p.word }));

  return (
    <>
      <ScreenHeader title="Chờ xác nhận" />
      {items.length === 0 ? (
        <p className="px-6 pt-6 text-body italic text-muted">
          Không còn khoản nào chờ.{" "}
          <Link href="/" className="text-accent-text underline">
            Về trang chính
          </Link>
        </p>
      ) : (
        <PendingBanner items={items} categories={categories} savings={wallets.data ?? []} />
      )}
    </>
  );
}
