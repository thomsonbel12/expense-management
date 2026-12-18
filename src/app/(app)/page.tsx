import type { CategoryOption } from "@/components/ConfirmCard";
import EntryBar from "@/components/EntryBar";
import HomeHero from "@/components/home/HomeHero";
import RecurringBanner from "@/components/RecurringBanner";
import TxnList, { type TxnRow } from "@/components/TxnList";
import { debtCashRows } from "@/lib/debt/cash-rows";
import WalletRow from "@/components/wallets/WalletRow";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, todayVN } from "@/lib/dates";
import type { TxnKind } from "@/lib/entries/commit";
import { dueDate, dueRecurring } from "@/lib/recurring";
import { cumulativeExpense, sameDayIn, shiftMonth, spendDelta } from "@/lib/stats";
import { budgetAlert, categoryBudgets, monthSummary, type Txn } from "@/lib/summary";
import Link from "next/link";
import { readAll } from "@/lib/db/read-all";
import { createServerSupabase } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { accountBalance, HIDE_BALANCE_COOKIE, savingsTotal } from "@/lib/wallets";
import { loadAccountFlows, loadWallets } from "@/lib/wallets-data";
import { loadCardLinks, loadCards, type CardLink } from "@/lib/cards-data";
import type { TxnCard } from "@/components/ConfirmCard";
import CardDueBanner from "@/components/cards/CardDueBanner";
import { cardSummaries, dueReminders, upcomingCharge, upcomingText } from "@/lib/cards";
import { loadDebts } from "@/lib/debt/loadDebts";
import { bookView } from "@/lib/debt/book";
import { normalizePerson } from "@/lib/entries/commit";

/**
 * The Ví row's figures. Never allowed to break Trang chính: if wallets cannot be read (for example the
 * database has not had migration 0007 yet) the row is simply left out.
 */
async function walletSummary(supabase: Awaited<ReturnType<typeof createServerSupabase>>): Promise<{ account: number | null; savings: number | null } | null> {
  try {
    const { wallets, moves } = await loadWallets(supabase);
    const account = wallets.find((w) => w.kind === "account");
    const savings = wallets.filter((w) => w.kind === "savings");
    return {
      account: account ? await (async () => {
        const { flows, cardPayments, debtCash } = await loadAccountFlows(supabase, account.openedOn);
        return accountBalance(account, flows, moves, undefined, cardPayments, debtCash);
      })() : null,
      savings: savings.length > 0 ? savingsTotal(savings, moves) : null,
    };
  } catch (e) {
    console.error("home wallets", e);
    return null;
  }
}

export default async function Page() {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const today = todayVN();
  const month = monthOf(today);
  const monthStart = `${month}-01`;
  // last month too: the hero compares this month's spending with the same days of last month
  const prevMonth = shiftMonth(month, -1);
  const monthEnd = `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;

  const [cats, profile, monthTxns, recent, recurring, wallets] = await Promise.all([
    supabase.from("categories").select("id, name, kind, system_key, monthly_budget").order("created_at"),
    supabase.from("profiles").select("monthly_budget").eq("user_id", user.id).maybeSingle(),
    // two months can pass the 1000-row cap of one select: read them page by page
    readAll(
      (a, b) =>
        supabase
          .from("transactions")
          .select("id, kind, category_id, amount, occurred_on, recurring_item_id")
          .gte("occurred_on", `${prevMonth}-01`)
          .lte("occurred_on", monthEnd)
          .order("occurred_on")
          .order("id")
          .range(a, b),
      "home",
    ),
    supabase
      .from("transactions")
      .select("id, kind, category_id, amount, occurred_on, note, source, receipt_path")
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("recurring_items")
      .select("id, kind, category_id, amount, day_of_month, note, active")
      .eq("active", true),
    walletSummary(supabase),
  ]);
  for (const r of [cats, profile, recent, recurring]) {
    if (r.error) throw new Error(`home: ${r.error.message}`);
  }

  const categories: CategoryOption[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as TxnKind,
    systemKey: c.system_key,
  }));

  const twoMonths: Txn[] = monthTxns.map((t) => ({
    id: t.id,
    kind: t.kind as TxnKind,
    categoryId: t.category_id,
    amount: t.amount,
    occurredOn: t.occurred_on,
  }));
  // monthSummary keeps only the given month's rows
  const summary = monthSummary(twoMonths, month);
  const nameOf = new Map((cats.data ?? []).map((c) => [c.id, c.name]));
  // categories at 80% of their budget or over, fullest first (at most 3 lines)
  const budgetAlerts = categoryBudgets(
    summary.expenseByCategory,
    (cats.data ?? []).flatMap((c) => (c.monthly_budget ? [{ categoryId: c.id, budget: c.monthly_budget }] : [])),
  )
    .filter((b) => b.status !== "ok")
    .slice(0, 3)
    .map((b) => ({ id: b.categoryId, text: budgetAlert(nameOf.get(b.categoryId) ?? "Khác", b), over: b.status === "over" }));
  const day = Number(today.slice(8, 10));
  const prevSamePeriod = monthSummary(
    twoMonths.filter((t) => t.occurredOn <= sameDayIn(prevMonth, day)),
    prevMonth,
  );

  // last month's running spend for the hero's dashed reference line (null for a first month)
  const prevSummary = monthSummary(twoMonths, prevMonth);
  const prevRunning =
    prevSummary.expense > 0 ? cumulativeExpense(prevSummary.byDay, prevMonth, lastDayOfMonth(prevMonth)) : null;

  const logged = new Set(
    monthTxns.flatMap((t) => (t.recurring_item_id && t.occurred_on >= monthStart ? [t.recurring_item_id] : [])),
  );
  const due = dueRecurring(
    (recurring.data ?? []).map((i) => ({
      id: i.id,
      kind: i.kind as TxnKind,
      categoryId: i.category_id,
      amount: i.amount,
      dayOfMonth: i.day_of_month,
      note: i.note,
      active: i.active,
    })),
    logged,
    today,
  );

  const [cards, cardLinks, debts] = await Promise.all([
    loadCards(supabase),
    loadCardLinks(supabase, (recent.data ?? []).map((t) => t.id)),
    loadDebts(supabase),
  ]);
  const cardTotals = cardSummaries(cards, debts, today);
  const cardsDue = dueReminders(cardTotals, today);
  const upcoming = upcomingCharge(cardTotals);
  // repayments pick a name from the open debts (cards with something owed count as borrowed)
  const book = bookView(debts, today);
  const uniqueNames = (names: string[]) => [...new Map(names.map((n) => [normalizePerson(n), n.trim()])).values()];
  const debtPeople = {
    lent: uniqueNames(book.lent.map((r) => r.person)),
    borrowed: uniqueNames([...book.borrowed.map((r) => r.person), ...cardTotals.filter((c) => c.owed > 0).map((c) => c.name)]),
  };
  const cardOptions = cards.map((c) => ({ id: c.id, name: c.name }));

  const rows: TxnRow[] = (recent.data ?? []).map((t) => ({
    id: t.id,
    kind: t.kind as TxnKind,
    categoryId: t.category_id,
    amount: t.amount,
    occurredOn: t.occurred_on,
    note: t.note,
    source: t.source,
    hasReceipt: t.receipt_path !== null,
    card: cardOf(cardLinks.get(t.id)),
  }));
  // Sổ nợ cash rows over the same days as the 30 recent transactions (all of them when there are fewer)
  const oldestShown = rows.length === 30 ? rows[rows.length - 1].occurredOn : "";
  const debtRows = debtCashRows(debts).filter((r) => r.occurredOn >= oldestShown);

  return (
    <>
      {/* the navy band: the hero is the screen's title ("Số dư tháng 12"), repainted by the .band tokens */}
      <div className="band pt-[env(safe-area-inset-top)]">
        <HomeHero
        data={{
          monthNumber: Number(month.slice(5, 7)),
          income: summary.income,
          expense: summary.expense,
          net: summary.net,
          delta: spendDelta(summary.expense, prevSamePeriod.expense),
          spark: { values: cumulativeExpense(summary.byDay, month, day), daysInMonth: lastDayOfMonth(month), prev: prevRunning },
          budget: profile.data?.monthly_budget ?? null,
        }}
      />
      </div>
      {wallets && <WalletRow account={wallets.account} savings={wallets.savings} upcoming={upcoming && upcomingText(upcoming)} initialHidden={(await cookies()).get(HIDE_BALANCE_COOKIE)?.value === "1"} />}
      <RecurringBanner
        items={due.map((i) => ({
          id: i.id,
          kind: i.kind,
          categoryId: i.categoryId,
          amount: i.amount,
          note: i.note,
          dueDate: dueDate(i, month),
        }))}
        today={today}
      />
      <CardDueBanner items={cardsDue} today={today} />
      {budgetAlerts.length > 0 && (
        <ul aria-label="Ngân sách theo nhóm" className="mx-6 mt-4 space-y-1 border-l-2 border-accent py-0.5 pl-3">
          {budgetAlerts.map((a) => (
            <li key={a.id}>
              <Link href="/thong-ke" className={`text-body hover:underline ${a.over ? "text-accent-text" : "text-ink"}`}>
                {a.text}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <TxnList rows={rows} categories={categories} cards={cardOptions} debtRows={debtRows} today={today} />
      {/* room for the entry line, which sits on top of the tab bar */}
      <div aria-hidden className="h-16" />
      <EntryBar userId={user.id} categories={categories} cards={cardOptions} debtPeople={debtPeople} today={today} />
    </>
  );
}

function cardOf(link: CardLink | undefined): TxnCard | null {
  return link ? { id: link.cardId, name: link.cardName, paid: link.paid } : null;
}
