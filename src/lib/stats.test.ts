import { describe, it, expect } from "vitest";
import { categoryShares, expenseInsight, lastMonths, shiftMonth } from "./stats";

describe("shiftMonth / lastMonths", () => {
  it("crosses year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("lists n months ending at the given month, oldest first", () => {
    expect(lastMonths("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});

describe("categoryShares", () => {
  it("sorts by amount desc with rounded percent of the total", () => {
    expect(categoryShares({ a: 100, b: 300, c: 100 })).toEqual([
      { categoryId: "b", amount: 300, percent: 60 },
      { categoryId: "a", amount: 100, percent: 20 },
      { categoryId: "c", amount: 100, percent: 20 },
    ]);
  });
  it("is empty for no spending and ignores zero amounts", () => {
    expect(categoryShares({})).toEqual([]);
    expect(categoryShares({ a: 0 })).toEqual([]);
  });
});

describe("expenseInsight", () => {
  it("says less when spending dropped", () => {
    expect(expenseInsight(880, 1000)).toBe("Chi tháng này ít hơn tháng trước 12%");
  });
  it("says more when spending rose", () => {
    expect(expenseInsight(1500, 1000)).toBe("Chi tháng này nhiều hơn tháng trước 50%");
  });
  it("says equal when the rounded change is 0", () => {
    expect(expenseInsight(1000, 1000)).toBe("Chi tháng này bằng tháng trước");
    expect(expenseInsight(1001, 1000)).toBe("Chi tháng này bằng tháng trước");
  });
  it("is null when last month had no expense", () => {
    expect(expenseInsight(500, 0)).toBeNull();
  });
});
