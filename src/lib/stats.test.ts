import { describe, it, expect } from "vitest";
import { todayVN } from "./dates";
import { monthSummary } from "./summary";
import { averagePerDay, categoryShares, cumulativeExpense, expenseInsight, lastMonths, projectedMonthEnd, sameDayIn, shiftMonth, spendDelta, yearOverview } from "./stats";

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

describe("yearOverview", () => {
  const t = (id: string, kind: "income" | "expense", amount: number, occurredOn: string) => ({ id, kind, categoryId: "c", amount, occurredOn });

  it("gives 12 empty months for an empty year", () => {
    const y = yearOverview([], 2026);
    expect(y.months).toHaveLength(12);
    expect(y.months[0].month).toBe("2026-01");
    expect(y.months[11].month).toBe("2026-12");
    expect(y.months.every((m) => !m.hasData && m.leftover === 0)).toBe(true);
    expect(y.totals).toEqual({ income: 0, expense: 0, leftover: 0 });
  });

  it("sums a partial year; leftover = income − expense", () => {
    const y = yearOverview([t("1", "income", 10_000_000, "2026-03-01"), t("2", "expense", 4_000_000, "2026-03-15"), t("3", "expense", 500_000, "2026-05-02")], 2026);
    expect(y.months[2]).toMatchObject({ income: 10_000_000, expense: 4_000_000, leftover: 6_000_000, hasData: true });
    expect(y.months[3].hasData).toBe(false);
    expect(y.months[4]).toMatchObject({ income: 0, expense: 500_000, leftover: -500_000, hasData: true });
    expect(y.totals).toEqual({ income: 10_000_000, expense: 4_500_000, leftover: 5_500_000 });
  });

  it("keeps a negative month negative", () => {
    expect(yearOverview([t("1", "expense", 90_000, "2026-07-10")], 2026).months[6].leftover).toBe(-90_000);
  });

  it("puts 1 Jan and 31 Dec in the right months and ignores other years", () => {
    const y = yearOverview([t("1", "income", 1, "2026-01-01"), t("2", "expense", 2, "2026-12-31"), t("3", "income", 99, "2025-12-31"), t("4", "income", 99, "2027-01-01")], 2026);
    expect(y.months[0]).toMatchObject({ income: 1, expense: 0 });
    expect(y.months[11]).toMatchObject({ income: 0, expense: 2 });
    expect(y.totals).toEqual({ income: 1, expense: 2, leftover: -1 });
  });

  it("totals equal the sum of monthSummary per month (loans are not Txn rows)", () => {
    const rows = [t("1", "income", 7, "2026-02-03"), t("2", "expense", 3, "2026-02-04"), t("3", "expense", 5, "2026-09-09")];
    const y = yearOverview(rows, 2026);
    let inc = 0;
    let exp = 0;
    for (let m = 1; m <= 12; m++) {
      const s = monthSummary(rows, `2026-${String(m).padStart(2, "0")}`);
      inc += s.income;
      exp += s.expense;
    }
    expect(y.totals).toEqual({ income: inc, expense: exp, leftover: inc - exp });
  });
});

describe("projectedMonthEnd", () => {
  it("carries the daily average over the whole month", () => {
    expect(projectedMonthEnd(160000, 16, 31)).toBe(310000);
    expect(projectedMonthEnd(100, 3, 31)).toBe(1033);
    expect(projectedMonthEnd(50000, 1, 28)).toBe(1400000);
  });
  it("is null with no spend, on the last day and past it", () => {
    expect(projectedMonthEnd(0, 5, 31)).toBeNull();
    expect(projectedMonthEnd(1000, 31, 31)).toBeNull();
    expect(projectedMonthEnd(1000, 32, 31)).toBeNull();
  });
});
