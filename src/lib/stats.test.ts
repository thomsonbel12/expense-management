import { describe, it, expect } from "vitest";
import { todayVN } from "./dates";
import { averagePerDay, categoryShares, cumulativeExpense, expenseInsight, lastMonths, sameDayIn, shiftMonth, spendDelta } from "./stats";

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

describe("averagePerDay", () => {
  it("current month divides by days elapsed including today", () => {
    expect(averagePerDay(160000, "2026-12", "2026-12-16")).toEqual({ amount: 10000, days: 16 });
    expect(averagePerDay(100, "2026-12", "2026-12-03")).toEqual({ amount: 33, days: 3 });
  });
  it("first day and last day of the current month", () => {
    expect(averagePerDay(50000, "2026-12", "2026-12-01")).toEqual({ amount: 50000, days: 1 });
    expect(averagePerDay(310000, "2026-12", "2026-12-31")).toEqual({ amount: 10000, days: 31 });
  });
  it("past month divides by its length, incl. leap year", () => {
    expect(averagePerDay(280000, "2027-02", "2027-03-05")?.days).toBe(28);
    expect(averagePerDay(290000, "2028-02", "2028-03-05")).toEqual({ amount: 10000, days: 29 });
    expect(averagePerDay(300000, "2026-11", "2026-12-05")?.days).toBe(30);
    expect(averagePerDay(310000, "2026-10", "2026-12-05")?.days).toBe(31);
  });
  it("future month has no average", () => {
    expect(averagePerDay(0, "2027-01", "2026-12-16")).toBeNull();
  });
  it("zero spend is 0", () => {
    expect(averagePerDay(0, "2026-12", "2026-12-16")).toEqual({ amount: 0, days: 16 });
  });
  it("rounds to integer đồng", () => {
    expect(averagePerDay(10, "2026-12", "2026-12-04")?.amount).toBe(3);
    expect(averagePerDay(11, "2026-12", "2026-12-06")?.amount).toBe(2);
  });
  it("uses the Vietnam date: 23:30 UTC on the last day is already the 1st", () => {
    const today = todayVN(new Date("2026-11-30T23:30:00Z"));
    expect(today).toBe("2026-12-01");
    expect(averagePerDay(40000, "2026-12", today)).toEqual({ amount: 40000, days: 1 });
    expect(averagePerDay(300000, "2026-11", today)).toEqual({ amount: 10000, days: 30 });
  });
});

describe("spendDelta", () => {
  it("compares against the same stretch of last month", () => {
    expect(spendDelta(880, 1000)).toEqual({ percent: 12, direction: "less" });
    expect(spendDelta(1250, 1000)).toEqual({ percent: 25, direction: "more" });
    expect(spendDelta(1001, 1000)).toEqual({ percent: 0, direction: "same" });
  });
  it("is null when last month had nothing to compare with", () => {
    expect(spendDelta(500, 0)).toBeNull();
  });
});

describe("sameDayIn", () => {
  it("clamps to the month's last day", () => {
    expect(sameDayIn("2026-11", 31)).toBe("2026-11-30");
    expect(sameDayIn("2026-02", 30)).toBe("2026-02-28");
    expect(sameDayIn("2026-11", 7)).toBe("2026-11-07");
  });
});

describe("cumulativeExpense", () => {
  it("adds up day by day, skipping days without entries", () => {
    const byDay = { "2026-12-01": { expense: 10 }, "2026-12-03": { expense: 5 }, "2026-12-09": { expense: 99 } };
    expect(cumulativeExpense(byDay, "2026-12", 4)).toEqual([10, 10, 15, 15]);
    expect(cumulativeExpense({}, "2026-12", 2)).toEqual([0, 0]);
  });
});
