import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CategoryOption } from "@/components/ConfirmCard";
import MonthGrid from "@/components/MonthGrid";
import TxnList, { type TxnRow } from "@/components/TxnList";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { buildMonthGrid } from "@/lib/calendar";
import { lastDayOfMonth, monthOf, todayVN } from "@/lib/dates";
import { bookView, type BookRow } from "@/lib/debt/book";
import { loadDebts } from "@/lib/debt/loadDebts";
import type { TxnKind } from "@/lib/entries/commit";
import { formatVndShort } from "@/lib/money";
import { dueDate } from "@/lib/recurring";
import { monthSummary } from "@/lib/summary";
import { createServerSupabase } from "@/lib/supabase/server";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function peopleLine(label: string, rows: BookRow[]): string | null {
  if (rows.length === 0) return null;
  return `${label}: ${rows.map((r) => `${r.person} ${formatVndShort(r.totalOwed)}`).join(", ")}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const { m, d } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const today = todayVN();
  const month = m && MONTH.test(m) ? m : monthOf(today);
  const selected = d && DAY.test(d) && monthOf(d) === month ? d : month === monthOf(today) ? today : null;
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;

  const [cats, txns, recurring, debts] = await Promise.all([
    supabase.from("categories").select("id, name, kind, system_key").order("created_at"),
    supabase
      .from("transactions")
      .select("id, kind, category_id, amount, occurred_on, note, source, receipt_path")
      .gte("occurred_on", monthStart)
      .lte("occurred_on", monthEnd)
      .order("occurred_on")
      .order("created_at", { ascending: false }),
    supabase.from("recurring_items").select("id, kind, category_id, amount, day_of_month, note, active").eq("active", true),
    loadDebts(supabase),
  ]);
  for (const r of [cats, txns, recurring]) {
    if (r.error) throw new Error(`lich: ${r.error.message}`);
  }

  const categories: CategoryOption[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as TxnKind,
    systemKey: c.system_key,
  }));
  const rows: TxnRow[] = (txns.data ?? []).map((t) => ({
    id: t.id,
    kind: t.kind as TxnKind,
    categoryId: t.category_id,
    amount: t.amount,
    occurredOn: t.occurred_on,
    note: t.note,
    source: t.source,
    hasReceipt: t.receipt_path !== null,
  }));
  const summary = monthSummary(
    rows.map((r) => ({ id: r.id, kind: r.kind, categoryId: r.categoryId, amount: r.amount, occurredOn: r.occurredOn })),
    month,
  );

  const dueByDay: Record<string, string[]> = {};
  for (const i of recurring.data ?? []) {
    const date = dueDate(
      { id: i.id, kind: i.kind as TxnKind, categoryId: i.category_id, amount: i.amount, dayOfMonth: i.day_of_month, note: i.note, active: i.active },
      month,
    );
    (dueByDay[date] ??= []).push(i.id);
  }

  const weeks = buildMonthGrid(month, summary.byDay, dueByDay);
  const dayRows = selected ? rows.filter((r) => r.occurredOn === selected) : [];
  const book = bookView(debts, today);
  const debtLines = [peopleLine("Đang cho mượn", book.lent), peopleLine("Đang mượn", book.borrowed)].filter(Boolean);
  const year = month.slice(0, 4);
  const navClass =
    "grid size-11 place-items-center rounded-control text-tim hover:bg-tim-soft focus-visible:outline-2";

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${year}`}>
        <div className="flex items-center justify-between gap-3">
          <dl className="grid flex-1 grid-cols-3 gap-2">
            <div>
              <dt className="text-caption text-muted">Vào</dt>
              <dd className="text-row font-semibold tabular-nums text-vao">{formatVndShort(summary.income)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Ra</dt>
              <dd className="text-row font-semibold tabular-nums text-ink">{formatVndShort(summary.expense)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted">Còn</dt>
              <dd className="text-row font-semibold tabular-nums text-ink">{formatVndShort(summary.net)}</dd>
            </div>
          </dl>
          <nav aria-label="Chuyển tháng" className="-mr-2 flex">
            <Link href={`/lich?m=${shiftMonth(month, -1)}`} aria-label="Tháng trước" className={navClass}>
              <ChevronLeft aria-hidden size={22} />
            </Link>
            <Link href={`/lich?m=${shiftMonth(month, 1)}`} aria-label="Tháng sau" className={navClass}>
              <ChevronRight aria-hidden size={22} />
            </Link>
          </nav>
        </div>
      </ScreenHeader>

      <MonthGrid month={month} weeks={weeks} selected={selected} today={today} />

      {rows.length === 0 && <EmptyMonth />}

      {selected && rows.length > 0 &&
        (dayRows.length > 0 ? (
          <TxnList rows={dayRows} categories={categories} today={today} />
        ) : (
          <p className="mx-5 mt-5 text-body text-muted">Không có khoản nào ngày {selected.slice(8)}/{selected.slice(5, 7)}.</p>
        ))}

      {debtLines.length > 0 && (
        <section aria-label="Sổ nợ đang mở" className="mx-5 mt-6 space-y-1 border-t border-line pt-4">
          {debtLines.map((l) => (
            <p key={l} className="text-body text-ink">
              {l}
            </p>
          ))}
        </section>
      )}
      <div aria-hidden className="h-24" />
    </>
  );
}

/** A calendar page with a pencil mark: 1.5px ink strokes, one tim accent. */
function EmptyMonth() {
  return (
    <section className="px-5 pt-6">
      <svg
        aria-hidden
        viewBox="0 0 128 96"
        className="h-24 w-auto text-ink"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="24" y="12" width="80" height="76" rx="8" />
        <path d="M24 32h80M46 6v12M82 6v12" />
        <path d="M40 46h8M60 46h8M80 46h8M40 60h8M60 60h8M40 74h8M60 74h8" />
        <path className="text-tim" stroke="currentColor" d="M78 56l6 6 10-12" />
      </svg>
      <p className="mt-4 max-w-[34ch] text-body text-ink">Tháng này chưa có khoản nào. Ghi khoản đầu tiên ở ô nhập trên trang chính.</p>
    </section>
  );
}
