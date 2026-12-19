import Link from "next/link";
import { ChevronRight, Info, LogOut } from "lucide-react";
import BankIngest from "@/components/settings/BankIngest";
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
import { formatVnd } from "@/lib/money";
import { overallBudget } from "@/lib/summary";

export default async function Page() {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const [profile, cats, recurring, ingest] = await Promise.all([
    supabase.from("profiles").select("monthly_budget, ingest_skip_words, ingest_review_all").eq("user_id", user.id).maybeSingle(),
    supabase.from("categories").select("id, name, kind, system_key, icon, monthly_budget").order("created_at").order("name"),
    supabase
      .from("recurring_items")
      .select("id, kind, category_id, amount, day_of_month, note, active")
      .order("day_of_month")
      .order("created_at"),
    supabase.from("ingest_tokens").select("created_at").maybeSingle(),
  ]);
  for (const r of [profile, cats, recurring, ingest]) {
    if (r.error) throw new Error(`settings: ${r.error.message}`);
  }

  const categories: SettingsCategory[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as SettingsCategory["kind"],
    systemKey: c.system_key,
    icon: c.icon,
    budget: c.monthly_budget,
  }));
  // once any category has a budget, the month's budget is their sum (see overallBudget)
  const groupsTotal = overallBudget(categories.filter((c) => c.kind === "expense").map((c) => c.budget ?? null), null);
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
          <p className="flex gap-2.5 border-l-2 border-accent py-0.5 pl-3 text-body text-ink">
            <Info aria-hidden size={16} strokeWidth={1.5} className="mt-1 shrink-0 text-accent-text" />
            Bạn đang dùng thử. Dữ liệu mẫu tự quay về như cũ mỗi ngày.
          </p>
        )}
      </ScreenHeader>

      <Section id="giao-dien" title="Giao diện" intro="Tự động theo cài đặt của điện thoại, hoặc chọn sáng hay tối.">
        <ThemePicker />
      </Section>

      <Section id="ngan-sach" title="Ngân sách tháng" intro="Trang chính báo khi bạn chi gần hết hoặc vượt số này.">
        {groupsTotal !== null ? (
          <p className="px-6 text-body text-ink">
            <span className="num">{formatVnd(groupsTotal)}</span> mỗi tháng
            <span className="mt-1.5 block text-caption italic text-muted">
              Là tổng ngân sách các nhóm bên dưới. Bỏ hết ngân sách nhóm thì dùng lại số bạn tự nhập.
            </span>
          </p>
        ) : (
          <BudgetForm budget={profile.data?.monthly_budget ?? null} />
        )}
      </Section>

      <Section id="danh-muc" title="Danh mục" intro="Danh mục có sẵn đổi tên được. Danh mục bạn thêm có thể xoá khi chưa có giao dịch nào.">
        <CategoryManager categories={categories} />
      </Section>

      <Section id="vi" title="Ví" intro="Số dư tài khoản, ví tiết kiệm, và mỗi tháng gửi vào hay rút ra bao nhiêu.">
        <Link
          href="/vi"
          className="press-soft mx-6 flex min-h-14 items-center justify-between gap-3 border-y border-rule text-row text-ink hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
        >
          Mở Ví
          <ChevronRight aria-hidden size={18} strokeWidth={1.25} className="shrink-0 text-muted" />
        </Link>
      </Section>

      <Section id="khoan-co-dinh" title="Khoản cố định" intro="Tiền nhà, lương, điện nước… Đến ngày, trang chính nhắc bạn ghi.">
        <RecurringManager items={items} categories={categories} />
      </Section>

      {!user.isDemo && (
        <Section id="ngan-hang" title="Tự ghi từ ngân hàng" intro="Phím tắt trên iPhone gửi tin biến động số dư về đây, app tự ghi khoản thu hoặc chi.">
          <BankIngest since={ingest.data?.created_at ?? null} skipWords={profile.data?.ingest_skip_words ?? []} reviewAll={profile.data?.ingest_review_all ?? false} />
        </Section>
      )}

      {!user.isDemo && (
        <Section id="du-lieu" title="Dữ liệu" intro="Tải bản sao về máy, hoặc khôi phục từ một bản đã tải.">
          <DataSection />
        </Section>
      )}

      <form action={signOut} className="mx-6 mb-6 mt-12">
        <button
          type="submit"
          className="press flex min-h-12 w-full items-center justify-center gap-2 rounded-tag border border-rule-strong font-mono text-[0.875rem] font-medium text-ink hover:border-ink"
        >
          <LogOut aria-hidden size={16} strokeWidth={1.25} />
          Đăng xuất
        </button>
      </form>
    </>
  );
}
