import { niceTicks } from "@/lib/chart-ticks";
import { formatVndShort } from "@/lib/money";
import { projectedMonthEnd } from "@/lib/stats";

type Delta = { percent: number; direction: "less" | "more" | "same" } | null;

/** "−3% so với tháng trước": the gap to last month at the same day, for the label at the end dot. */
export function deltaShort(delta: NonNullable<Delta>): string {
  if (delta.direction === "same") return "bằng tháng trước";
  return `${delta.direction === "less" ? "−" : "+"}${delta.percent}% so với tháng trước`;
}

const W = 312;
const H = 110;
const PAD = 4;
const TOP = 16; // y of the top gridline
const BASE = 82; // y of the baseline
const FONT = 11;

/**
 * Running spend of this month on the Trang chính hero, set like a ledger plate: three hairline gridlines
 * with mono figures, the month as a thin dashed reference line, the budget as a labelled rule, day marks
 * 1, 10, 20 and the last day, and a direct label at the vermilion end dot. x spreads the month over its
 * own length, so the line stops at today. Only existing tokens (no raw colours); text is muted or ink.
 */
export default function Sparkline({
  values,
  prev,
  daysInMonth,
  budget,
  delta,
  label,
}: {
  /** this month's running expense, one value per day so far */
  values: number[];
  /** last month's running expense per day (null when it had no spend), clipped to this month's length */
  prev: number[] | null;
  daysInMonth: number;
  budget: number | null;
  delta: Delta;
  label: string;
}) {
  const today = values.length;
  const current = values[today - 1] ?? 0;
  const hasSpend = current > 0;
  const prevLine = prev ? prev.slice(0, daysInMonth) : null;

  const dataMax = Math.max(current, ...(prevLine ?? [0]));
  const showBudget =
    budget !== null && budget > 0 && (dataMax === 0 || budget <= dataMax * 4);
  const { ticks, top } = niceTicks(Math.max(dataMax, showBudget ? budget : 0));
  // pace: the straight line to the projected month end; it never stretches the scale, so it is left out
  // when it would run off the top
  const projected = projectedMonthEnd(current, today, daysInMonth);
  const pace = projected !== null && projected <= top ? projected : null;

  const xOf = (day: number) =>
    PAD +
    (daysInMonth <= 1 ? 0 : ((day - 1) / (daysInMonth - 1)) * (W - 2 * PAD));
  const yOf = (v: number) => BASE - (Math.min(v, top) / top) * (BASE - TOP);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const poly = (vs: number[]) =>
    vs.map((v, i) => `${r1(xOf(i + 1))},${r1(yOf(v))}`).join(" ");

  const by = showBudget ? yOf(budget) : 0;
  // the stretch of the line above the budget, from the crossing on
  let overPoints: string | null = null;
  if (showBudget && current > budget) {
    const i = values.findIndex((v) => v > budget);
    const pts: string[] = [];
    if (i > 0) {
      const t = (budget - values[i - 1]) / (values[i] - values[i - 1]);
      pts.push(`${r1(xOf(i) + t * (xOf(i + 1) - xOf(i)))},${r1(by)}`);
    }
    for (let j = i; j < values.length; j++)
      pts.push(`${r1(xOf(j + 1))},${r1(yOf(values[j]))}`);
    if (pts.length > 1) overPoints = pts.join(" ");
  }

  const dx = xOf(today);
  const dy = yOf(current);
  const gapText = delta ? deltaShort(delta) : null;
  const textWidth = Math.max(gapText ? gapText.length * 6.1 : 0, 48);
  // near the top (the budget rule, the top gridline) there is no room above the dot: set the label under it
  const crowded = dy < TOP + 34;
  const nearRight = crowded ? dx + 8 + textWidth > W : dx > W * 0.5;
  const endX = nearRight ? dx - 8 : dx + 8;
  const endAnchor = nearRight ? "end" : "start";
  const endTop = crowded ? dy + 15 : Math.max(dy - 17, 11); // baseline of the amount; the gap line sits under it
  const endTexts = hasSpend
    ? { amount: formatVndShort(current), gap: gapText }
    : null;

  // the budget label goes left when the end label would sit on top of it at the right
  const budgetLeft =
    showBudget && hasSpend && dx > W * 0.5 && Math.abs(by - dy) < 40;
  const tickLabels = ticks.flatMap((t, i) => {
    if (i === 0) return [];
    const gy = yOf(t);
    if (showBudget && Math.abs(gy - by) < 1.5) return []; // the budget rule says it
    if (showBudget && budgetLeft && Math.abs(gy - by) < 14) return [];
    return [{ t, gy }];
  });

  const halo = {
    stroke: "var(--paper)",
    strokeWidth: 3,
    paintOrder: "stroke" as const,
    strokeLinejoin: "round" as const,
  };
  const dayMarks: { day: number; anchor: "start" | "middle" | "end" }[] = [
    { day: 1, anchor: "start" },
    { day: 10, anchor: "middle" },
    { day: 20, anchor: "middle" },
    { day: daysInMonth, anchor: "end" },
  ];

  return (
    <figure className="m-0">
      <div className="relative">
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full overflow-visible"
        >
          {/* gridlines: top and middle hairlines, the baseline a touch stronger */}
          {ticks.slice(1).map((t) => {
            const gy = yOf(t);
            if (showBudget && Math.abs(gy - by) < 1.5) return null;
            return (
              <line
                key={t}
                x1={0}
                x2={W}
                y1={gy}
                y2={gy}
                stroke="var(--rule)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          <line
            x1={0}
            x2={W}
            y1={BASE}
            y2={BASE}
            stroke="var(--rule-strong)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />

          {/* a budget far above the spend would flatten the line: it is named, with an arrow, instead of drawn */}
          {budget !== null && budget > 0 && !showBudget && (
            <text x={W} y={TOP - 4} textAnchor="end" className="num" fontSize={FONT} fill="var(--muted)" {...halo}>
              Ngân sách {formatVndShort(budget)} ↑
            </text>
          )}

          {/* the budget as a rule with its name */}
          {showBudget && (
            <g>
              <line
                x1={0}
                x2={W}
                y1={by}
                y2={by}
                stroke="var(--rule-strong)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={budgetLeft ? 0 : W}
                y={by - 4}
                textAnchor={budgetLeft ? "start" : "end"}
                className="num"
                fontSize={FONT}
                fill={current > budget ? "var(--accent-text)" : "var(--muted)"}
                {...halo}
              >
                Ngân sách {formatVndShort(budget)}
              </text>
            </g>
          )}

          {/* gridline figures sit on their line, at the left */}
          {tickLabels.map(({ t, gy }) => (
            <text
              key={t}
              x={0}
              y={gy - 4}
              className="num"
              fontSize={FONT}
              fill="var(--muted)"
              {...halo}
            >
              {formatVndShort(t)}
            </text>
          ))}

          {/* day marks */}
          {dayMarks.map(({ day, anchor }) => (
            <text
              key={day}
              x={anchor === "start" ? 0 : anchor === "end" ? W : xOf(day)}
              y={BASE + 18}
              textAnchor={anchor}
              className="num"
              fontSize={FONT}
              fill="var(--muted)"
            >
              {day}
            </text>
          ))}

          {/* today: a hairline up from the baseline and a vermilion tick on it */}
          <line
            x1={dx}
            x2={dx}
            y1={TOP}
            y2={BASE}
            stroke="var(--rule)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={dx}
            x2={dx}
            y1={BASE - 3}
            y2={BASE + 5}
            stroke="var(--accent)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />

          {/* last month, for the same days */}
          {prevLine && prevLine.length > 1 && (
            <polyline
              points={poly(prevLine)}
              fill="none"
              stroke="var(--muted)"
              strokeWidth={1}
              strokeDasharray="2 3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* pace: the daily average so far carried to the end of the month */}
          {pace !== null && (
            <g>
              <line
                x1={xOf(1)}
                y1={yOf(0)}
                x2={xOf(daysInMonth)}
                y2={yOf(pace)}
                stroke="var(--rule-strong)"
                strokeWidth={1}
                strokeDasharray="1 3"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* the label is the first thing to go when the chart gets busy (a 360px screen, a long label) */}
              {!(
                showBudget &&
                Math.abs(yOf(pace) - by) < 16 &&
                !budgetLeft
              ) && (
                <text
                  x={W}
                  y={yOf(pace) + (yOf(pace) < TOP + 14 ? 13 : -5)}
                  textAnchor="end"
                  className="num"
                  fontSize={10}
                  fill="var(--muted)"
                  {...halo}
                >
                  đà chi {formatVndShort(pace)}
                </text>
              )}
            </g>
          )}

          {/* this month */}
          {values.length > 1 && hasSpend && (
            <polyline
              points={poly(values)}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {overPoints && (
            <polyline
              points={overPoints}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {hasSpend && <circle cx={dx} cy={dy} r={3} fill="var(--accent)" />}
          {endTexts && (
            <g textAnchor={endAnchor}>
              <text
                x={endX}
                y={endTop}
                className="num"
                fontSize={12}
                fill="var(--ink)"
                {...halo}
              >
                {endTexts.amount}
              </text>
              {endTexts.gap && (
                <text
                  x={endX}
                  y={endTop + 13}
                  className="num"
                  fontSize={10}
                  fill="var(--muted)"
                  {...halo}
                >
                  {endTexts.gap}
                </text>
              )}
            </g>
          )}
        </svg>
        {!hasSpend && (
          <p
            className="pointer-events-none absolute inset-x-0 text-center text-caption italic text-muted"
            style={{
              top: `${((BASE + (TOP + BASE) / 2) / 2 / H) * 100}%`,
              transform: "translateY(-50%)",
            }}
          >
            <span className="bg-paper px-2">Chưa có khoản chi</span>
          </p>
        )}
      </div>
      <figcaption className="label mt-2 flex gap-5">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block w-4 border-t-[1.5px] border-ink"
          />
          Tháng này
        </span>
        {prevLine && (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block w-4 border-t border-dashed border-muted"
            />
            Tháng trước
          </span>
        )}
      </figcaption>
    </figure>
  );
}
