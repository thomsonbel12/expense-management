/**
 * Running spend of this month on the Trang chính hero: one thin tim-text line, a small dot at today,
 * no fill and no legend. x spreads the month over its own length, so the line stops at today.
 */
export default function Sparkline({ values, daysInMonth, label }: { values: number[]; daysInMonth: number; label: string }) {
  const W = 300;
  const H = 44;
  const PAD = 4;
  const max = Math.max(1, ...values);
  const pts = values.map(
    (v, i) =>
      [
        Math.round(((daysInMonth <= 1 ? 0 : i / (daysInMonth - 1)) * (W - 2 * PAD) + PAD) * 10) / 10,
        Math.round((H - PAD - (v / max) * (H - 2 * PAD)) * 10) / 10,
      ] as const,
  );
  const last = pts[pts.length - 1];
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible">
      <line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke="var(--line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {pts.length > 1 && (
        <polyline
          points={pts.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="var(--tim-text)"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {last && <circle cx={last[0]} cy={last[1]} r={3} fill="var(--tim-text)" />}
    </svg>
  );
}
