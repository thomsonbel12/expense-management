import { notFound } from "next/navigation";
import CardActions from "@/components/cards/CardActions";
import type { CategoryOption } from "@/components/ConfirmCard";
import Money from "@/components/ui/Money";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { cardSummaries } from "@/lib/cards";
import { loadCards } from "@/lib/cards-data";
import { todayVN } from "@/lib/dates";
import { snapshot } from "@/lib/debt/debt";
import { loadDebts } from "@/lib/debt/loadDebts";
import type { TxnKind } from "@/lib/entries/commit";
import { formatVnd } from "@/lib/money";
import { createServerSupabase } from "@/lib/supabase/server";

const dmy = (d: string) => d.split("-").reverse().join("/");
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createServerSupabase();
  const [cards, debts, cats] = await Promise.all([
    loadCards(supabase),
    loadDebts(supabase),
    supabase.from("categories").select("id, name, kind, system_key").order("created_at"),
  ]);
  if (cats.error) throw new Error(`card page: ${cats.error.message}`);
  const card = cards.find((c) => c.id === id);
  if (!card) notFound();

  const today = todayVN();
  const [summary] = cardSummaries([card], debts, today);
  const own = debts.filter((d) => d.cardId === card.id);
  const items = own
    .map((d) => ({ debt: d, snap: snapshot(d.terms, d.events, today) }))
    .filter(({ snap }) => snap.status === "open");
  // one Trả thẻ writes an event on each item it reaches, all in one statement: group them back
  const payments = new Map<string, { onDate: string; amount: number; note: string }>();
  for (const d of own) {
    for (const e of d.events) {
      if (e.kind !== "payment") continue;
      const key = `${e.onDate}|${e.createdAt}`;
      const p = payments.get(key) ?? { onDate: e.onDate, amount: 0, note: e.note };
      p.amount += e.amount;
      payments.set(key, p);
    }
  }
  const history = [...payments.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, p]) => ({ key, ...p }));
  const categories: CategoryOption[] = (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, kind: c.kind as TxnKind, systemKey: c.system_key }));
  const feeCategory = categories.find((c) => c.systemKey === "lai_di_vay");

  return (
    <>
      <ScreenHeader
        title={card.name}
        back={{ href: "/so-no", label: "Sổ nợ" }}
        amount={summary.owed}
        amountKind="debt"
        amountLabel={summary.owed > 0 ? "Đang nợ" : "Hết nợ"}
      />

      <section aria-label="Thông tin thẻ" className="mx-6 mt-6">
        <dl className="border-t border-rule">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5">
            <dt className="label">Hạn kế tiếp</dt>
            <dd className="num text-row text-ink">{summary.nextDue ? dm(summary.nextDue) : "chưa đặt"}</dd>
          </div>
          {card.lateRateBp > 0 && (
            <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5">
              <dt className="label">Lãi khi trễ hạn</dt>
              <dd className="num text-row text-ink">{String(card.lateRateBp / 100).replace(".", ",")}%/tháng</dd>
            </div>
          )}
        </dl>
      </section>

      <CardActions
        card={card}
        owed={summary.owed}
        today={today}
        categories={categories}
        cards={cards.map((c) => ({ id: c.id, name: c.name }))}
        feeCategoryName={feeCategory?.name ?? null}
      />

      <section aria-labelledby="items" className="mt-10">
        <h2 id="items" className="border-b border-rule px-6 pb-2 text-section">
          Món còn nợ
        </h2>
        {items.length === 0 ? (
          <p className="px-6 py-5 text-body italic text-muted">Không còn món nào.</p>
        ) : (
          <ul>
            {items.map(({ debt, snap }) => (
              <li key={debt.id} className="mx-6 flex min-h-16 items-start gap-3 border-b border-rule py-3 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-row text-ink">{debt.note || `Mua ${formatVnd(debt.terms.principal)}`}</span>
                  <span className="label block">{dmy(debt.terms.startDate)}</span>
                </span>
                <Money amount={snap.totalOwed} kind="debt" className="pt-[0.1875rem]" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history" className="mt-10">
        <h2 id="history" className="border-b border-rule px-6 pb-2 text-section">
          Lịch sử trả
        </h2>
        {history.length === 0 ? (
          <p className="px-6 py-5 text-body italic text-muted">Chưa có lần trả nào.</p>
        ) : (
          <ul>
            {history.map((p) => (
              <li key={p.key} className="mx-6 flex min-h-16 items-start gap-3 border-b border-rule py-3 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-row text-ink">Trả {dmy(p.onDate)}</span>
                  {p.note && <span className="label block">{p.note}</span>}
                </span>
                <Money amount={p.amount} kind="debt" className="pt-[0.1875rem]" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
