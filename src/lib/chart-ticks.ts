/** Mantissas a tick step may take (times a power of ten): 1, 1,5, 2, 2,5, 3, 4, 5. */
const MANTISSAS = [1, 1.5, 2, 2.5, 3, 4, 5, 10];

/** Smallest scale shown, so a month with no spend (or a few đồng) still has a readable axis. */
const MIN_TOP = 1_000;
const EMPTY_TOP = 1_000_000;

export type NiceTicks = {
  /** 0, the middle gridline and the top one, ascending */
  ticks: [number, number, number];
  /** the top of the scale (the last tick); every value up to `max` fits under it */
  top: number;
};

/**
 * Three "nice" gridline values for a money chart: the baseline 0, one in the middle and a top that is
 * the smallest round figure at or above `max`. The step is 1, 1,5, 2, 2,5, 3, 4 or 5 times a power
 * of ten, so labels read 2tr, 4tr, 6tr rather than 1,87tr. Zero, negative or non-finite `max` gives
 * the quiet default scale (0, 500k, 1tr); tiny values bottom out at 0, 500đ, 1k so đồng amounts stay sane.
 */
export function niceTicks(max: number): NiceTicks {
  if (!Number.isFinite(max) || max <= 0) return { ticks: [0, EMPTY_TOP / 2, EMPTY_TOP], top: EMPTY_TOP };
  const need = Math.max(max, MIN_TOP) / 2; // smallest step the two intervals must cover
  const pow = 10 ** Math.floor(Math.log10(need));
  const step = pow * (MANTISSAS.find((m) => m * pow >= need - 1e-9) ?? 10);
  const rounded = Math.round(step);
  return { ticks: [0, rounded, rounded * 2], top: rounded * 2 };
}
