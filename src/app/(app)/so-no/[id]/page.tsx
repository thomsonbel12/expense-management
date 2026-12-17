import { notFound } from "next/navigation";
import DebtActions from "@/components/DebtActions";
import Money from "@/components/ui/Money";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { todayVN } from "@/lib/dates";
import { replay, snapshot } from "@/lib/debt/debt";
import Link from "next/link";
import { loadDebts } from "@/lib/debt/loadDebts";
import { loadCards } from "@/lib/cards-data";
import { formatVnd } from "@/lib/money";
import { createServerSupabase } from "@/lib/supabase/server";

const dmy = (d: string) => d.split("-").reverse().join("/");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createServerSupabase();
  const [debts, cards] = await Promise.all([loadDebts(supabase), loadCards(supabase)]);
  const debt = debts.find((d) => d.id === id);
  if (!debt) notFound();
  const card = debt.cardId ? cards.find((c) => c.id === debt.cardId) : undefined;

  const today = todayVN();
  const snap = snapshot(debt.terms, debt.events, today);
  const lent = debt.direction === "lent";
  const rate = debt.terms.rateBp > 0 ? `lãi ${String(debt.terms.rateBp / 100).replace(".", ",")}%/tháng` : "không lãi";
  const history = [...debt.events].reverse();

  return (
    <>
      <ScreenHeader
        title={debt.person}
        back={{ href: "/so-no", label: "Sổ nợ" }}
        amount={snap.totalOwed}
        amountKind="debt"
        amountLabel={snap.status === "closed" ? "Đã xong" : "Còn nợ tính đến hôm nay"}
      />

      {card && (
        <p className="mx-6 mt-6 text-body text-ink">
          <Link href={`/so-no/the/${card.id}`} className="text-accent-text underline decoration-1 underline-offset-4">
            Thuộc thẻ {card.name}
          </Link>
        </p>
      )}

      <section aria-label="Điều khoản" className="mx-6 mt-6">
        <p className="text-body text-ink">
          {lent ? `Cho ${debt.person} mượn` : `Mượn ${debt.person}`} {formatVnd(debt.terms.principal)} từ {dmy(debt.terms.startDate)}, {rate}.
        </p>
        {debt.note && <p className="mt-1 border-l-2 border-rule-strong pl-3 text-body italic text-muted">{debt.note}</p>}
        <dl className="mt-4 border-t border-rule">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5">
            <dt className="label">Gốc còn lại</dt>
            <dd><Money amount={snap.principal} kind="debt" size="row" /></dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5">
            <dt className="label">Lãi đang chạy</dt>
            <dd><Money amount={snap.runningInterest} kind="debt" size="row" /></dd>
          </div>
        </dl>
      </section>

      <DebtActions
        debtId={debt.id}
        person={debt.person}
        direction={debt.direction}
        today={today}
        minDate={replay(debt.terms, debt.events).lastDate}
        principal={snap.principal}
        interest={snap.runningInterest}
        totalOwed={snap.totalOwed}
        hasEvents={debt.events.length > 0}
        terms={{ principal: debt.terms.principal, ratePercent: debt.terms.rateBp / 100, startDate: debt.terms.startDate, note: debt.note }}
      />

      <section aria-labelledby="history" className="mt-10">
        <h2 id="history" className="border-b border-rule px-6 pb-2 text-section">
          Lịch sử
        </h2>
        {history.length === 0 ? (
          <p className="px-6 py-5 text-body italic text-muted">Chưa có lần trả nào.</p>
        ) : (
          <ul>
            {history.map((e) => (
              <li key={e.id} className="mx-6 flex min-h-16 items-start gap-3 border-b border-rule py-3 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-row text-ink">
                    {e.kind === "payment" ? (lent ? "Nhận trả" : "Trả") : "Bỏ qua"} {dmy(e.onDate)}
                  </span>
                  <span className="label block">
                    lãi {formatVnd(e.interestPart)}, gốc {formatVnd(e.principalPart)}
                    {e.note ? `, ${e.note}` : ""}
                  </span>
                </span>
                <Money amount={e.amount} kind="debt" className="pt-[0.1875rem]" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
