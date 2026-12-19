import { formatVndShort } from "@/lib/money";

/**
 * Category shares as a ring of arcs in each category's colour, the total in the middle.
 * Pure SVG: each arc is a stroked circle with a dash as long as its share.
 */
export default function CategoryDonut({ rows, total, label }: { rows: { id: string; amount: number; color: string }[]; total: number; label: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const gap = rows.length > 1 ? 1.5 : 0;
  let offset = 0;
  return (
    <div className="relative mx-auto mt-4 size-48">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--rule)" strokeWidth="11" />
        {rows.map((row) => {
          const len = (row.amount / total) * c;
          const arc = (
            <circle
              key={row.id}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={row.color}
              strokeWidth="11"
              strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return arc;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="label">{label}</span>
        <span className="num text-figure text-ink">{formatVndShort(total)}</span>
      </div>
    </div>
  );
}
