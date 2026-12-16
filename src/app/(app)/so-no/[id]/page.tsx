import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import DebtActions from "@/components/DebtActions";
import Money from "@/components/ui/Money";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { todayVN } from "@/lib/dates";
import { replay, snapshot } from "@/lib/debt/debt";
import { loadDebts } from "@/lib/debt/loadDebts";
import { formatVnd } from "@/lib/money";
import { createServerSupabase } from "@/lib/supabase/server";

const dmy = (d: string) => d.split("-").reverse().join("/");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createServerSupabase();
  const debt = (await loadDebts(supabase)).find((d) => d.id === id);
  if (!debt) notFound();

  const today = todayVN();
  const snap = snapshot(debt.terms, debt.events, today);
  const lent = debt.direction === "lent";
  const rate = debt.terms.rateBp > 0 ? `lãi ${String(debt.terms.rateBp / 100).replace(".", ",")}%/tháng` : "không lãi";
  const history = [...debt.events].reverse();

  return (
    <>
      <ScreenHeader title={debt.person} amount={snap.totalOwed} amountKind="debt" amountLabel={snap.status === "closed" ? "Đã xong" : "Còn nợ tính đến hôm nay"}>
        <Link href="/so-no" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-body font-medium text-tim">
          <ChevronLeft aria-hidden size={18} />
          Sổ nợ
        </Link>
      </ScreenHeader>

      <section aria-label="Điều khoản" className="mx-4 mt-5 rounded-card bg-card px-4 py-3">
        <p className="text-body text-ink">
          {lent ? `Cho ${debt.person} mượn` : `Mượn ${debt.person}`} {formatVnd(debt.terms.principal)} từ {dmy(debt.terms.startDate)}, {rate}.
        </p>
        {debt.note && <p className="mt-1 text-body italic text-muted">{debt.note}</p>}
        <dl className="mt-3 space-y-1.5 border-t border-line pt-3">
          <div className="flex justify-between gap-3">
            <dt className="text-body text-muted">Gốc còn lại</dt>
            <dd><Money amount={snap.principal} kind="debt" size="row" /></dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-body text-muted">Lãi đang chạy</dt>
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

      <section aria-labelledby="history" className="mt-6">
        <h2 id="history" className="px-5 text-body font-semibold text-muted">
          Lịch sử
        </h2>
        {history.length === 0 ? (
          <p className="mx-5 mt-2 text-body text-muted">Chưa có lần trả nào.</p>
        ) : (
          <ul className="mx-4 mt-2 overflow-hidden rounded-card bg-card">
            {history.map((e) => (
              <li key={e.id} className="flex min-h-14 items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-row font-medium text-ink">
                    {e.kind === "payment" ? (lent ? "Nhận trả" : "Trả") : "Bỏ qua"} {dmy(e.onDate)}
                  </span>
                  <span className="block text-caption text-muted">
                    lãi {formatVnd(e.interestPart)}, gốc {formatVnd(e.principalPart)}
                    {e.note ? `, ${e.note}` : ""}
                  </span>
                </span>
                <Money amount={e.amount} kind="debt" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
