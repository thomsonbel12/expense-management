import DebtBook from "@/components/DebtBook";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { bookView } from "@/lib/debt/book";
import { loadDebts } from "@/lib/debt/loadDebts";
import { todayVN } from "@/lib/dates";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createServerSupabase();
  const debts = await loadDebts(supabase);
  const view = bookView(debts, todayVN());
  return (
    <>
      <ScreenHeader title="Sổ nợ" />
      <DebtBook data={view} />
    </>
  );
}
