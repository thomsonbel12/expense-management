import { describe, expect, it } from "vitest";
import { niceTicks } from "./chart-ticks";

describe("niceTicks", () => {
  it("rounds the top up to a round figure and puts one gridline in the middle", () => {
    expect(niceTicks(5_700_000).ticks).toEqual([0, 3_000_000, 6_000_000]);
    expect(niceTicks(3_900_000).ticks).toEqual([0, 2_000_000, 4_000_000]);
    expect(niceTicks(8_000_000).ticks).toEqual([0, 4_000_000, 8_000_000]);
    expect(niceTicks(1_240_000).ticks).toEqual([0, 1_000_000, 2_000_000]);
  });
  it("never lets a value exceed the top", () => {
    for (const max of [1, 999, 1_001, 12_345, 987_654, 2_000_001, 49_999_999, 123_456_789, 9_876_543_210]) {
      const { top, ticks } = niceTicks(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(ticks[2]).toBe(top);
      expect(ticks[1] * 2).toBe(top);
      expect(top).toBeLessThanOrEqual(Math.max(max, 1000) * 2 + 1);
    }
  });
  it("keeps tiny amounts sane (0 to a few thousand đồng)", () => {
    expect(niceTicks(1).ticks).toEqual([0, 500, 1_000]);
    expect(niceTicks(3_500).ticks).toEqual([0, 2_000, 4_000]);
    expect(niceTicks(1_000).ticks).toEqual([0, 500, 1_000]);
  });
  it("gives integer ticks", () => {
    for (const max of [1, 77, 1234, 4321, 1_111_111]) {
      for (const t of niceTicks(max).ticks) expect(Number.isInteger(t)).toBe(true);
    }
  });
  it("falls back to a quiet default scale for no spend or bad input", () => {
    const quiet = [0, 500_000, 1_000_000];
    expect(niceTicks(0).ticks).toEqual(quiet);
    expect(niceTicks(-5).ticks).toEqual(quiet);
    expect(niceTicks(NaN).ticks).toEqual(quiet);
    expect(niceTicks(Infinity).ticks).toEqual(quiet);
  });
});
