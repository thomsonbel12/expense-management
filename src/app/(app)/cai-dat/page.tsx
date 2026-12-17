import { Database, Info, LogOut, Palette, Repeat, Tags, Wallet } from "lucide-react";
import BudgetForm from "@/components/settings/BudgetForm";
import CategoryManager, { type SettingsCategory } from "@/components/settings/CategoryManager";
import DataSection from "@/components/settings/DataSection";
import RecurringManager, { type SettingsRecurring } from "@/components/settings/RecurringManager";
import ThemePicker from "@/components/settings/ThemePicker";
import { Section } from "@/components/settings/Section";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { signOut } from "@/app/login/actions";
import { requireUser } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function Page() {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const [profile, cats, recurring] = await Promise.all([
    supabase.from("profiles").select("monthly_budget").eq("user_id", user.id).maybeSingle(),
    supabase.from("categories").select("id, name, kind, system_key").order("created_at").order("name"),
    supabase
      .from("recurring_items")
      .select("id, kind, category_id, amount, day_of_month, note, active")
      .order("day_of_month")
      .order("created_at"),
  ]);
  for (const r of [profile, cats, recurring]) {
    if (r.error) throw new Error(`settings: ${r.error.message}`);
  }

  const categories: SettingsCategory[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as SettingsCategory["kind"],
    systemKey: c.system_key,
  }));
  const items: SettingsRecurring[] = (recurring.data ?? []).map((i) => ({
    id: i.id,
    kind: i.kind as SettingsRecurring["kind"],
    categoryId: i.category_id,
    amount: i.amount,
    dayOfMonth: i.day_of_month,
    note: i.note,
    active: i.active,
  }));

  return (
    <>
      <ScreenHeader title="Cài đặt">
        {user.isDemo && (
          <p className="glass-list flex gap-2.5 rounded-card px-4 py-3 text-body text-muted">
            <Info aria-hidden size={18} className="mt-0.5 shrink-0 text-tim-text" />
            Bạn đang dùng thử. Dữ liệu mẫu tự quay về như cũ mỗi ngày.
          </p>
        )}
      </ScreenHeader>

      <Section id="giao-dien" title="Giao diện" icon={Palette} intro="Tự động theo cài đặt của điện thoại, hoặc chọn sáng hay tối.">
        <ThemePicker />
      </Section>

      <Section id="ngan-sach" title="Ngân sách tháng" icon={Wallet} intro="Trang chính báo khi bạn chi gần hết hoặc vượt số này.">
        <BudgetForm budget={profile.data?.monthly_budget ?? null} />
      </Section>

      <Section id="danh-muc" title="Danh mục" icon={Tags} intro="Danh mục có sẵn đổi tên được. Danh mục bạn thêm có thể xoá khi chưa có giao dịch nào.">
        <CategoryManager categories={categories} />
      </Section>

      <Section id="khoan-co-dinh" title="Khoản cố định" icon={Repeat} intro="Tiền nhà, lương, điện nước… Đến ngày, trang chính nhắc bạn ghi.">
        <RecurringManager items={items} categories={categories} />
      </Section>

      {!user.isDemo && (
        <Section id="du-lieu" title="Dữ liệu" icon={Database} intro="Tải bản sao về máy, hoặc khôi phục từ một bản đã tải.">
          <DataSection />
        </Section>
      )}

      <form action={signOut} className="mx-4 mt-4 mb-4">
        <button
          type="submit"
          className="press press-soft glass-list flex min-h-12 w-full items-center justify-center gap-2 rounded-card text-body font-semibold text-ink hover:bg-tim-soft"
        >
          <LogOut aria-hidden size={18} />
          Đăng xuất
        </button>
      </form>
    </>
  );
}
