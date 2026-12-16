"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd, formatVndShort } from "@/lib/money";
import { useTheme } from "@/lib/theme";
import { TOKENS } from "@/lib/theme-tokens";

export type MonthBars = { month: string; income: number; expense: number };

const NAME: Record<string, string> = { income: "Vào", expense: "Ra" };

/** Income (green) vs expense (ink) per month; Recharts only for this chart. Colors come from the theme tokens of the theme on screen. */
export default function MonthsChart({ data }: { data: MonthBars[] }) {
  const c = TOKENS[useTheme()];
  const rows = data.map((d) => ({ ...d, label: `T${Number(d.month.slice(5, 7))}` }));
  return (
    <div>
      <div className="mb-2 flex gap-4 text-caption text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-vao" /> Vào
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-ink" /> Ra
        </span>
      </div>
      <div role="img" aria-label={`Thu chi 6 tháng: ${rows.map((r) => `${r.label} vào ${formatVnd(r.income)}, ra ${formatVnd(r.expense)}`).join("; ")}`}>
        <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 340, height: 200 }}>
          <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={3} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={c.muted} strokeOpacity={0.35} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.muted, fontSize: 13 }} />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tick={{ fill: c.muted, fontSize: 12 }}
              tickFormatter={(v: number) => (v === 0 ? "0" : formatVndShort(v))}
            />
            <Tooltip
              cursor={{ fill: c["tim-soft"] }}
              formatter={(v, name) => [formatVnd(Number(v)), NAME[String(name)] ?? String(name)]}
              contentStyle={{ borderRadius: 14, border: `1px solid ${c.line}`, background: c.card, color: c.text, fontSize: 13 }}
              labelStyle={{ color: c.text }}
              itemStyle={{ color: c.text }}
            />
            <Bar dataKey="income" fill={c.vao} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" fill={c.text} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
