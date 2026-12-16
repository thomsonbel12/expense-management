import { describe, it, expect } from "vitest";
import { buildMonthGrid, heatLevel } from "./calendar";

describe("buildMonthGrid", () => {
  const grid = buildMonthGrid(
    "2026-12",
    { "2026-12-05": { income: 0, expense: 85_000 }, "2026-12-31": { income: 12_000_000, expense: 0 } },
    { "2026-12-31": ["rent"] },
  );
  it("starts Monday: Tuesday 1st has one leading null, 5 rows of 7", () => {
    expect(grid).toHaveLength(5);
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid[0][0].date).toBeNull();
    expect(grid[0][1].date).toBe("2026-12-01");
  });
  it("places totals and due icons, trailing cells are null", () => {
    const flat = grid.flat();
    expect(flat.find((c) => c.date === "2026-12-05")).toMatchObject({ expense: 85_000, income: 0, dueIcons: [] });
    expect(flat.find((c) => c.date === "2026-12-31")).toMatchObject({ income: 12_000_000, dueIcons: ["rent"] });
    expect(grid[4][4].date).toBeNull();
    expect(grid[4][3].date).toBe("2026-12-31");
  });
  it("Sunday-first month needs 6 leading nulls", () => {
    expect(buildMonthGrid("2026-02", {}, {})[0].filter((c) => c.date === null)).toHaveLength(6);
  });
});

describe("heatLevel", () => {
  const month = [10, 20, 30, 40, 0, 0];
  it("is 0 for no expense", () => expect(heatLevel(0, month)).toBe(0));
  it("ranks by quartile among non-zero days", () => {
    expect([10, 20, 30, 40].map((e) => heatLevel(e, month))).toEqual([1, 2, 3, 4]);
  });
  it("single spending day is the top level", () => expect(heatLevel(5, [5, 0])).toBe(4));
  it("all days tied: every day gets the top level", () => {
    expect([7, 7, 7, 7].map((e) => heatLevel(e, [7, 7, 7, 7]))).toEqual([4, 4, 4, 4]);
  });
  it("ties share a level", () => {
    const days = [10, 10, 20, 40];
    expect(days.map((e) => heatLevel(e, days))).toEqual([2, 2, 3, 4]);
  });
});
