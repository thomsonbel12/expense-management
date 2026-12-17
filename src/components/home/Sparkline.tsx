/**
 * Running spend of this month (accent line, soft fill, a dot at today) over last month's (dashed, muted),
 * on the Trang chính hero. Each series is one value per day; x spreads each month over its own length,
 * so at today's dot the gap to the dashed line is the change shown in the chip above.
 */
export default function Sparkline({
  current,
  previous,
  daysInMonth,
  label,
}: {
  current: number[];
  previous: number[];
  daysInMonth: number;
  label: string;
}) {
  const W = 300;
  const H = 64;
  const PAD = 5;
  const max = Math.max(1, ...current, ...previous) * 1.06;
  const pt = (v: number, i: number, len: number) =>
    [Math.round(((len <= 1 ? 0 : i / (len - 1)) * (W - 2 * PAD) + PAD) * 10) / 10, Math.round((H - PAD - (v / max) * (H - 2 * PAD)) * 10) / 10] as const;
  const line = (vals: number[], len: number) => vals.map((v, i) => pt(v, i, len).join(",")).join(" ");
  const cur = current.map((v, i) => pt(v, i, daysInMonth));
  const last = cur[cur.length - 1];
  const area = cur.length > 1 ? `M${cur[0][0]},${H - PAD} L${cur.map((p) => p.join(",")).join(" L")} L${last[0]},${H - PAD} Z` : "";

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible">
      <defs>
        <linearGradient id="spark-stroke" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--accent-line-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--accent-line-b)" }} />
        </linearGradient>
        <linearGradient id="spark-fill" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2={H}>
          <stop offset="0" style={{ stopColor: "var(--accent-line-b)", stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: "var(--accent-line-a)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {previous.length > 1 && (
        <polyline
          points={line(previous, previous.length)}
          fill="none"
          stroke="var(--muted)"
          strokeOpacity={0.55}
          strokeWidth={1.5}
          strokeDasharray="3 4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {area && <path d={area} fill="url(#spark-fill)" className="rise-in" />}
      {cur.length > 1 && (
        <polyline
          points={cur.map((p) => p.join(",")).join(" ")}
          pathLength={1}
          fill="none"
          stroke="url(#spark-stroke)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="spark-draw"
        />
      )}
      {last && (
        <circle cx={last[0]} cy={last[1]} r={4} fill="var(--accent-line-b)" stroke="var(--card)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}
