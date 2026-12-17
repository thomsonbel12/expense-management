import CategoryIcon, { categoryTintVar } from "@/components/ui/CategoryIcon";
import Money from "@/components/ui/Money";

export type CategoryBar = {
  id: string;
  name: string;
  systemKey: string | null;
  amount: number;
  percent: number;
};

/** Horizontal bars, one row per expense category, already sorted by amount desc. */
export default function CategoryChart({ rows }: { rows: CategoryBar[] }) {
  const max = rows[0]?.amount ?? 1;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 py-3.5">
          <CategoryIcon systemKey={r.systemKey} name={r.name} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-row">{r.name}</span>
              <Money amount={r.amount} kind="expense" size="row" />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
                <div
                  className="tint-bar bar-grow h-full rounded-full"
                  style={{ width: `${Math.max(2, (r.amount * 100) / max)}%`, "--tint": categoryTintVar(r.systemKey) } as React.CSSProperties}
                />
              </div>
              <span className="num w-10 text-right text-caption font-medium text-muted">{r.percent}%</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
