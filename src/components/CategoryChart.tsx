import CategoryIcon, { categoryPigment } from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";

export type CategoryBar = {
  id: string;
  name: string;
  systemKey: string | null;
  amount: number;
  percent: number;
};

/**
 * Expense by category, sorted by amount: ruled rows with a 2px bar under each name in the category's
 * pigment (custom categories in ink), and the share in mono at the end of the bar.
 */
export default function CategoryChart({ rows }: { rows: CategoryBar[] }) {
  const max = rows[0]?.amount ?? 1;
  return (
    <ul className="mt-2">
      {rows.map((r) => (
        <li key={r.id} className="flex items-start gap-3.5 border-b border-rule py-3.5 last:border-b-0">
          <span className="-mt-0.5">
            <CategoryIcon systemKey={r.systemKey} name={r.name} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-row">{r.name}</span>
              <Money amount={r.amount} kind="expense" />
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-0.5 flex-1 bg-rule">
                <div
                  className="h-full bg-ink"
                  style={{
                    width: `${Math.max(1, (r.amount * 100) / max)}%`,
                    ...(categoryPigment(r.systemKey) ? { backgroundColor: `var(--cat-${categoryPigment(r.systemKey)})` } : {}),
                  }}
                />
              </div>
              <span className="num w-9 text-right text-label text-muted">{r.percent}%</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
