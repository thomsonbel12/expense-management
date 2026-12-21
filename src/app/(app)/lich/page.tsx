import type { CategoryOption } from "@/components/ConfirmCard";
import CategoryChart from "@/components/CategoryChart";
import MonthGrid from "@/components/MonthGrid";
import MonthStrip from "@/components/MonthStrip";
import TxnList, { type TxnRow } from "@/components/TxnList";
import { debtCashRows, savingsCashRows } from "@/lib/debt/cash-rows";
import { loadWallets } from "@/lib/wallets-data";
import EmptyState from "@/components/ui/EmptyState";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { requireUser } from "@/lib/auth/session";
import { buildMonthGrid } from "@/lib/calendar";
import { dayParam, lastDayOfMonth, monthOf, monthParam, todayVN } from "@/lib/dates";
import { bookView, type BookRow } from "@/lib/debt/book";
import { loadDebts } from "@/lib/debt/loadDebts";
import { loadCards } from "@/lib/cards-data";
import { cardSummaries } from "@/lib/cards";
import type { TxnKind } from "@/lib/entries/commit";
import { formatVndShort } from "@/lib/money";
import { dueDate } from "@/lib/recurring";
import { categoryShares } from "@/lib/stats";
import { monthSummary } from "@/lib/summary";
import { createServerSupabase } from "@/lib/supabase/server";

function peopleLine(label: string, rows: BookRow[]): string | null {
  if (rows.length === 0) return null;
  return `${label}: ${rows.map((r) => `${r.person} ${formatVndShort(r.totalOwed)}`).join(", ")}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const { m, d } = await searchParams;
  await requireUser();
  const supabase = await createServerSupabase();
  const today = todayVN();
  const month = monthParam(m, monthOf(today));
  const selected = dayParam(d, month) ?? (month === monthOf(today) ? today : null);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;

  const [cats, txns, recurring, debts, cards, wallets] = await Promise.all([
    supabase.from("categories").select("id, name, kind, system_key, icon").order("created_at"),
    supabase
      .from("transactions")
      .select("id, kind, category_id, amount, occurred_on, note, source, receipt_path")
      .gte("occurred_on", monthStart)
      .lte("occurred_on", monthEnd)
      .order("occurred_on")
      .order("created_at", { ascending: false }),
    supabase.from("recurring_items").select("id, kind, category_id, amount, day_of_month, note, active").eq("active", true),
    loadDebts(supabase),
    loadCards(supabase),
    loadWallets(supabase),
  ]);
  const cardNames = new Map(cards.map((c) => [c.id, c.name]));
  // the purchase each card debt came from (its debt is already loaded for the Sổ nợ line)
  const cardByTxn = new Map(
    debts.flatMap((d) =>
      d.purchaseTransactionId && d.cardId
        ? [[d.purchaseTransactionId, { id: d.cardId, name: cardNames.get(d.cardId) ?? d.person, paid: d.events.length > 0 }] as const]
        : [],
    ),
  );
  for (const r of [cats, txns, recurring]) {
    if (r.error) throw new Error(`lich: ${r.error.message}`);
  }

  const categories: CategoryOption[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as TxnKind,
    systemKey: c.system_key,
    icon: c.icon,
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
    card: cardByTxn.get(t.id) ?? null,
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
  // the due day of each card with something owed, clamped to this month's end (31 → 28/2)
  const cardDueDays = cardSummaries(cards, debts, today)
    .filter((c) => c.owed > 0 && c.dueDay !== null)
    .map((c) => Math.min(c.dueDay!, lastDayOfMonth(month)));
  const dayRows = selected ? rows.filter((r) => r.occurredOn === selected) : [];
  // the same ruled category bars as Thống kê, for the selected day (the whole month when no day is picked)
  const catById = new Map(categories.map((c) => [c.id, c]));
  const barSource = selected ? dayRows : rows;
  const bars = categoryShares(monthSummary(barSource.map((r) => ({ id: r.id, kind: r.kind, categoryId: r.categoryId, amount: r.amount, occurredOn: r.occurredOn })), month).expenseByCategory).map((s) => {
    const c = catById.get(s.categoryId);
    return { id: s.categoryId, name: c?.name ?? "Khác", systemKey: c?.systemKey ?? null, icon: c?.icon, amount: s.amount, percent: s.percent };
  });
  const savingsRows = savingsCashRows(wallets.moves, new Map(wallets.wallets.map((w) => [w.id, w.name])));
  const monthDebtRows = [...debtCashRows(debts), ...savingsRows].filter((r) => r.occurredOn >= monthStart && r.occurredOn <= monthEnd);
  const dayDebtRows = monthDebtRows.filter((r) => r.occurredOn === selected);
  const book = bookView(debts, today);
  const debtLines = [peopleLine("Đang cho mượn", book.lent), peopleLine("Đang mượn", book.borrowed), peopleLine("Đang giữ hộ", book.held)].filter(Boolean);
  const year = month.slice(0, 4);

  return (
    <>
      <ScreenHeader title={`Tháng ${Number(month.slice(5, 7))}, ${year}`}>
        <MonthStrip path="/lich" month={month} summary={summary} />
      </ScreenHeader>

      <MonthGrid month={month} weeks={weeks} selected={selected} today={today} cardDueDays={cardDueDays} />

      {rows.length === 0 && monthDebtRows.length === 0 && <EmptyMonth />}

      {bars.length > 0 && (
        <section aria-label="Chi theo nhóm" className="px-6 pt-6">
          <h2 className="label">Chi theo nhóm{selected ? ` · ${selected.slice(8)}/${selected.slice(5, 7)}` : ""}</h2>
          <CategoryChart rows={bars} />
        </section>
      )}

      {selected && (rows.length > 0 || monthDebtRows.length > 0) &&
        (dayRows.length > 0 || dayDebtRows.length > 0 ? (
          <TxnList rows={dayRows} categories={categories} cards={cards.map((c) => ({ id: c.id, name: c.name }))} debtRows={dayDebtRows} today={today} />
        ) : (
          <p className="px-6 pt-6 text-body italic text-muted">Không có khoản nào ngày {selected.slice(8)}/{selected.slice(5, 7)}.</p>
        ))}

      {debtLines.length > 0 && (
        <section aria-label="Sổ nợ đang mở" className="mx-6 mt-6 space-y-1 border-l-2 border-rule-strong py-0.5 pl-3">
          {debtLines.map((l) => (
            <p key={l} className="text-caption text-muted">
              {l}
            </p>
          ))}
        </section>
      )}
    </>
  );
}

/** A calendar page with a vermilion tick: an ink engraving. */
function EmptyMonth() {
  return (
    <EmptyState
      className="mt-2"
      title="Tháng này chưa có khoản nào"
      art={
        <svg aria-hidden viewBox="0 0 128 96" className="text-ink" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 12h80v76H24z" />
          <path d="M24 32h80M46 6v12M82 6v12" />
          <path d="M40 46h8M60 46h8M80 46h8M40 60h8M60 60h8M40 74h8M60 74h8" />
          <path className="text-accent-text" stroke="currentColor" d="M78 56l6 6 10-12" />
        </svg>
      }
    >
      Ghi khoản đầu tiên ở ô nhập trên trang chính.
    </EmptyState>
  );
}
