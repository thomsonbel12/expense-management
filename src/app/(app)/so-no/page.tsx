import DebtBook from "@/components/DebtBook";
import CardSection from "@/components/cards/CardSection";
import { cardSummaries } from "@/lib/cards";
import { loadCards } from "@/lib/cards-data";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { bookView } from "@/lib/debt/book";
import { loadDebts } from "@/lib/debt/loadDebts";
import { todayVN } from "@/lib/dates";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createServerSupabase();
  const [debts, cards] = await Promise.all([loadDebts(supabase), loadCards(supabase)]);
  const today = todayVN();
  const view = bookView(debts, today);
  return (
    <>
      <ScreenHeader title="Sổ nợ" />
      <DebtBook data={view} cards={<CardSection cards={cardSummaries(cards, debts, today)} />} hasCards={cards.length > 0} />
    </>
  );
}
