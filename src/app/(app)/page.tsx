import { loggingStreak } from "@/lib/streak";
import { categoryColor } from "@/components/ui/CategoryIcon";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { CategoryOption } from "@/components/ConfirmCard";
import EntryBar from "@/components/EntryBar";
import HomeHero from "@/components/home/HomeHero";
import RecurringBanner from "@/components/RecurringBanner";
import TxnList, { type TxnRow } from "@/components/TxnList";
import { debtCashRows, savingsCashRows, type DebtCashRow } from "@/lib/debt/cash-rows";
import WalletRow from "@/components/wallets/WalletRow";
import { requireUser } from "@/lib/auth/session";
import { lastDayOfMonth, monthOf, todayVN } from "@/lib/dates";
import type { TxnKind } from "@/lib/entries/commit";
import { dueDate, dueRecurring } from "@/lib/recurring";
import { cumulativeExpense, sameDayIn, shiftMonth, spendDelta } from "@/lib/stats";
import { categoryBudgets, overallBudget, monthSummary, unbudgetedSpend, type Txn } from "@/lib/summary";
import Link from "next/link";
import { readAll } from "@/lib/db/read-all";
import { createServerSupabase } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { accountBalance, goalProgress, HIDE_BALANCE_COOKIE, savingsBalance, savingsTotal, shortDong } from "@/lib/wallets";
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
type Goal = { id: string; name: string; percent: number; left: number };

async function walletSummary(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
): Promise<{ account: number | null; savings: number | null; goals: Goal[]; cashRows: DebtCashRow[] } | null> {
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
      goals: savings.flatMap((w) => {
        if (!w.goalAmount) return [];
        const g = goalProgress(savingsBalance(w, moves), w.goalAmount, w.goalDate ?? null, todayVN());
        return [{ id: w.id, name: w.name, percent: g.percent, left: g.left }];
      }),
      cashRows: savingsCashRows(moves, new Map(savings.map((w) => [w.id, w.name]))),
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

  const [cats, profile, monthTxns, recent, recurring, wallets, entryDates, pendingBank] = await Promise.all([
    supabase.from("categories").select("id, name, kind, system_key, icon, monthly_budget").order("created_at"),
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
    // shortcut: the latest 1000 entries bound the streak (months of daily logging), page further if that ever binds
    supabase.from("transactions").select("occurred_on").lte("occurred_on", today).order("occurred_on", { ascending: false }).limit(1000),
    supabase.from("bank_pending").select("id").limit(50),
  ]);
  // Chờ xác nhận is a convenience: an error there must not take Trang chính down
  if (pendingBank.error) console.error("home pending", pendingBank.error);
  for (const r of [cats, profile, recent, recurring, entryDates]) {
    if (r.error) throw new Error(`home: ${r.error.message}`);
  }

  const categories: CategoryOption[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as TxnKind,
    systemKey: c.system_key,
    icon: c.icon,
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
  const catOf = new Map((cats.data ?? []).map((c) => [c.id, c]));
  // every category with a budget, fullest first
  const budgets = categoryBudgets(
    summary.expenseByCategory,
    (cats.data ?? []).flatMap((c) => (c.monthly_budget ? [{ categoryId: c.id, budget: c.monthly_budget }] : [])),
  );
  const outside = unbudgetedSpend(summary.expenseByCategory, budgets.map((b) => b.categoryId));
  const outsideTotal = outside.reduce((n, o) => n + o.spent, 0);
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
    borrowed: uniqueNames([...book.borrowed.map((r) => r.person), ...book.held.map((r) => r.person), ...cardTotals.filter((c) => c.owed > 0).map((c) => c.name)]),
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
  const debtRows = [...debtCashRows(debts), ...(wallets?.cashRows ?? [])].filter((r) => r.occurredOn >= oldestShown);

  const hideBalance = (await cookies()).get(HIDE_BALANCE_COOKIE)?.value === "1";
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
          pending: pendingBank.data?.length ?? 0,
          streak: loggingStreak((entryDates.data ?? []).map((t) => t.occurred_on), today),
          budget: overallBudget((cats.data ?? []).filter((c) => c.kind === "expense").map((c) => c.monthly_budget), profile.data?.monthly_budget ?? null),
        }}
      />
      </div>
      {wallets && <WalletRow account={wallets.account} savings={wallets.savings} upcoming={upcoming && upcomingText(upcoming)} initialHidden={hideBalance} />}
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
      {wallets && wallets.goals.length > 0 && (
        <Meters
          title="Mục tiêu tiết kiệm"
          compact
          href="/vi"
          rows={wallets.goals.map((g) => ({
            id: g.id,
            name: g.name,
            figure: `${g.percent}%`,
            percent: g.percent,
            tone: "gain",
            // the eye on the Ví row hides amounts: keep the percent, drop the money
            note: g.left === 0 ? "Đã đạt mục tiêu" : hideBalance ? null : `Còn thiếu ${shortDong(g.left)}`,
          }))}
        />
      )}
      {budgets.length > 0 && (
        <Meters
          title="Ngân sách tháng"
          href="/thong-ke"
          total={(() => {
            const spent = budgets.reduce((n, b) => n + b.spent, 0);
            const budget = budgets.reduce((n, b) => n + b.budget, 0);
            const names = (st: string) => budgets.filter((b) => b.status === st).map((b) => nameOf.get(b.categoryId) ?? "Khác").join(", ");
            const over = names("over");
            const warn = names("warn");
            return {
              id: "total",
              name: "Tổng",
              figure: `${shortDong(spent)} / ${shortDong(budget)}`,
              percent: Math.round((spent * 100) / budget),
              tone: over || warn ? "accent" : "ink",
              note: [over ? `Vượt: ${over}` : warn ? `Sắp hết: ${warn}` : null, outsideTotal > 0 ? `Ngoài ngân sách ${shortDong(outsideTotal)}` : null]
                .filter(Boolean)
                .join(" · ") || null,
            };
          })()}
          outside={{
            total: shortDong(outsideTotal),
            rows: outside.map((o) => ({ id: o.categoryId, name: nameOf.get(o.categoryId) ?? "Khác", figure: shortDong(o.spent) })),
          }}
          rows={budgets.map((b) => ({
            id: b.categoryId,
            name: nameOf.get(b.categoryId) ?? "Khác",
            figure: `${shortDong(b.spent)} / ${shortDong(b.budget)}`,
            percent: b.percent,
            tone: b.status === "ok" ? "ink" : "accent",
            note: b.status === "over" ? `Vượt ${shortDong(b.spent - b.budget)}` : null,
            color: categoryColor({ id: b.categoryId, systemKey: catOf.get(b.categoryId)?.system_key ?? null, icon: catOf.get(b.categoryId)?.icon }),
          }))}
        />
      )}
      {(pendingBank.data?.length ?? 0) > 0 && (
        <Link
          href="/cho-xac-nhan"
          className="press-soft mx-6 mb-6 mt-6 flex min-h-14 items-center gap-3 border-y border-rule border-l-2 border-l-accent pl-4 text-left hover:bg-accent-wash/50 focus-visible:-outline-offset-2"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-row text-ink">Chờ xác nhận ({pendingBank.data!.length})</span>
            <span className="block text-caption italic text-muted">Thông báo ngân hàng có chữ như MoMo, tiết kiệm: chọn nhóm hoặc bỏ qua</span>
          </span>
          <ChevronRight aria-hidden size={18} strokeWidth={1.25} className="mr-1 shrink-0 text-muted" />
        </Link>
      )}
      <TxnList rows={rows} categories={categories} cards={cardOptions} debtRows={debtRows} today={today} />
      <EntryBar userId={user.id} categories={categories} cards={cardOptions} debtPeople={debtPeople} today={today} />
    </>
  );
}

function cardOf(link: CardLink | undefined): TxnCard | null {
  return link ? { id: link.cardId, name: link.cardName, paid: link.paid } : null;
}

type MeterRow = { id: string; name: string; figure: string; percent: number; tone: "ink" | "accent" | "gain"; note: string | null; /** bar colour while the tone is ink */ color?: string };

const METER_BAR = { ink: "bg-ink", accent: "bg-accent", gain: "bg-gain" };

function MeterLine({ r, compact = false }: { r: MeterRow; compact?: boolean }) {
  if (compact) {
    // one thin line: name, bar, figure
    return (
      <span className="flex items-center gap-3">
        <span className="min-w-0 max-w-[45%] shrink-0 truncate text-label text-ink">{r.name}</span>
        <span aria-hidden className="block h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-rule">
          <span className={`block h-full ${METER_BAR[r.tone]}`} style={{ width: `${Math.min(r.percent, 100)}%` }} />
        </span>
        <span className={`num shrink-0 text-label ${r.tone === "accent" ? "text-accent-text" : "text-muted"}`}>{r.figure}</span>
      </span>
    );
  }
  return (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body text-ink">{r.name}</span>
        <span className={`num shrink-0 text-label ${r.tone === "accent" ? "text-accent-text" : "text-muted"}`}>{r.figure}</span>
      </span>
      <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-rule">
        <span
          className={`block h-full ${r.color && r.tone === "ink" ? "" : METER_BAR[r.tone]}`}
          style={{ width: `${Math.min(r.percent, 100)}%`, ...(r.color && r.tone === "ink" ? { backgroundColor: r.color } : {}) }}
        />
      </span>
      {r.note && <span className={`mt-0.5 block text-caption italic ${r.tone === "accent" ? "text-accent-text" : "text-muted"}`}>{r.note}</span>}
    </>
  );
}

type Outside = { total: string; rows: { id: string; name: string; figure: string }[] };

/** Spending in categories with no budget: amounts only (nothing to measure against); a tap opens Danh mục to set one. */
function OutsideList({ outside }: { outside: Outside }) {
  return (
    <div aria-label="Ngoài ngân sách" role="group" className="mt-2 border-t border-rule pt-2">
      <p className="label flex items-baseline justify-between gap-3">
        Ngoài ngân sách
        <span className="num normal-case">{outside.total}</span>
      </p>
      <ul>
        {outside.rows.map((r) => (
          <li key={r.id}>
            <Link href="/cai-dat#danh-muc" className="flex min-h-8 items-baseline justify-between gap-3 py-1 hover:bg-accent-wash/50">
              <span className="min-w-0 truncate text-body text-ink">{r.name}</span>
              <span className="num shrink-0 text-label text-muted">{r.figure}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A short titled list of progress bars on Trang chính; each row opens `href`. With a `total` and
 * more than two rows it folds to that one line (warnings named in its note) and opens on tap.
 */
function Meters({ title, href, rows, total, outside, compact = false }: { title: string; href: string; rows: MeterRow[]; total?: MeterRow; outside?: Outside; compact?: boolean }) {
  const list = (
    <>
      <ul className="mt-1">
        {rows.map((r) => (
          <li key={r.id} className={compact ? "py-1" : "py-1.5"}>
            <Link href={href} className="block hover:bg-accent-wash/50">
              <MeterLine r={r} compact={compact} />
            </Link>
          </li>
        ))}
      </ul>
      {outside && outside.rows.length > 0 && <OutsideList outside={outside} />}
    </>
  );
  if (total && rows.length > 2) {
    return (
      <section aria-label={title} className="mx-6 mt-4 border-b border-rule pb-3">
        <details className="group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <span className="label flex min-h-8 items-center justify-between gap-2">
              {title}
              <span className="flex items-center gap-1 normal-case">
                <span className="group-open:hidden">{rows.length} nhóm</span>
                <span className="hidden group-open:inline">Thu gọn</span>
                <ChevronDown aria-hidden size={14} strokeWidth={1.5} className="transition-transform group-open:rotate-180" />
              </span>
            </span>
            <span className="block py-1.5 group-open:hidden">
              <MeterLine r={total} />
            </span>
          </summary>
          {list}
        </details>
      </section>
    );
  }
  return (
    <section aria-label={title} className={`mx-6 border-b border-rule ${compact ? "mt-3 pb-2" : "mt-4 pb-3"}`}>
      <Link href={href} className="label hover:underline">
        {title}
      </Link>
      {list}
    </section>
  );
}
