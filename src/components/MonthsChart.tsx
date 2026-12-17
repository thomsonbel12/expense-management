"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd, formatVndShort } from "@/lib/money";

export type MonthBars = { month: string; income: number; expense: number };

const NAME: Record<string, string> = { income: "Vào", expense: "Ra" };
const MONO = "var(--font-plex-mono), ui-monospace, monospace";

/**
 * Income (vermilion) against expense (ink) per month, square-topped bars on hairline gridlines, mono ticks.
 * Recharts only for this chart. Colors are CSS variables, so they follow the theme with no JS.
 */
export default function MonthsChart({ data }: { data: MonthBars[] }) {
  const rows = data.map((d) => ({ ...d, label: `T${Number(d.month.slice(5, 7))}` }));
  return (
    <div>
      <div className="label mb-3 flex gap-5">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-3 bg-accent" /> Vào
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-3 bg-ink" /> Ra
        </span>
      </div>
      <div role="img" aria-label={`Thu chi 6 tháng: ${rows.map((r) => `${r.label} vào ${formatVnd(r.income)}, ra ${formatVnd(r.expense)}`).join("; ")}`}>
        <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 340, height: 200 }}>
          <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--rule)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--rule-strong)" }} tick={{ fill: "var(--muted)", fontSize: 12, fontFamily: MONO }} />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: MONO }}
              tickFormatter={(v: number) => (v === 0 ? "0" : formatVndShort(v))}
            />
            <Tooltip
              cursor={{ fill: "var(--accent-wash)" }}
              formatter={(v, name) => [formatVnd(Number(v)), NAME[String(name)] ?? String(name)]}
              contentStyle={{ borderRadius: 2, border: "1px solid var(--rule)", background: "var(--raised)", color: "var(--ink)", fontSize: 13, fontFamily: MONO }}
              labelStyle={{ color: "var(--ink)" }}
              itemStyle={{ color: "var(--ink)" }}
            />
            <Bar dataKey="income" fill="var(--accent)" isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--ink)" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
