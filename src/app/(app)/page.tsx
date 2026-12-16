import ScreenHeader from "@/components/ui/ScreenHeader";
import { todayVN } from "@/lib/dates";

export default function Page() {
  const month = Number(todayVN().slice(5, 7));
  return (
    <>
      <ScreenHeader title={`Tháng ${month}`} amount={0} amountLabel="Đã chi trong tháng" />
      <section className="px-5 pt-6">
        <h2 className="text-body font-semibold text-muted">Hôm nay</h2>
        <p className="mt-3 rounded-card bg-card px-4 py-5 text-body text-ink">
          Chưa có khoản nào hôm nay. Gõ thử &ldquo;cà phê 25k&rdquo; ở ô bên dưới.
        </p>
      </section>
    </>
  );
}
