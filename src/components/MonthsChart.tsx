"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd, formatVndShort } from "@/lib/money";

export type MonthBars = { month: string; income: number; expense: number };

const NAME: Record<string, string> = { income: "Vào", expense: "Ra" };

/** Income (green) vs expense (accent gradient) per month; Recharts only for this chart. Colors are CSS variables, so they follow the theme with no JS (no light flash on a dark hard load). */
export default function MonthsChart({ data }: { data: MonthBars[] }) {
  const rows = data.map((d) => ({ ...d, label: `T${Number(d.month.slice(5, 7))}` }));
  return (
    <div>
      <div className="mb-2 flex gap-4 text-caption text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-vao" /> Vào
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="accent-fill size-2.5 rounded-sm" /> Ra
        </span>
      </div>
      <div role="img" aria-label={`Thu chi 6 tháng: ${rows.map((r) => `${r.label} vào ${formatVnd(r.income)}, ra ${formatVnd(r.expense)}`).join("; ")}`}>
        <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 340, height: 200 }}>
          <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={3} barCategoryGap="22%">
            <defs>
              <linearGradient id="months-ra" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--accent-line-b)" }} />
                <stop offset="1" style={{ stopColor: "var(--accent-line-a)" }} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--muted)" strokeOpacity={0.25} strokeDasharray="3 5" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 13 }} />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              tickFormatter={(v: number) => (v === 0 ? "0" : formatVndShort(v))}
            />
            <Tooltip
              cursor={{ fill: "var(--tim-soft)" }}
              formatter={(v, name) => [formatVnd(Number(v)), NAME[String(name)] ?? String(name)]}
              contentStyle={{ borderRadius: 14, border: "1px solid var(--line)", background: "var(--card)", color: "var(--text)", fontSize: 13 }}
              labelStyle={{ color: "var(--text)" }}
              itemStyle={{ color: "var(--text)" }}
            />
            <Bar dataKey="income" fill="var(--vao)" radius={[6, 6, 2, 2]} isAnimationActive={false} />
            <Bar dataKey="expense" fill="url(#months-ra)" radius={[6, 6, 2, 2]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
