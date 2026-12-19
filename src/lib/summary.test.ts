import { describe, it, expect } from "vitest";
import { monthSummary, monthlyTotals, budgetStatus, budgetAlertText, categoryBudgets, overallBudget, unbudgetedSpend, type Txn } from "./summary";

const t = (id: string, kind: Txn["kind"], categoryId: string, amount: number, occurredOn: string): Txn => ({ id, kind, categoryId, amount, occurredOn });
const txns: Txn[] = [
  t("1", "expense", "food", 35_000, "2026-12-01"),
  t("2", "expense", "food", 20_000, "2026-12-01"),
  t("3", "expense", "rent", 100_000, "2026-12-15"),
  t("4", "income", "salary", 500_000, "2026-12-15"),
  t("5", "expense", "food", 999, "2026-11-30"),
];

describe("monthSummary", () => {
  it("ignores other months and sums by day and category", () => {
    const s = monthSummary(txns, "2026-12");
    expect(s.income).toBe(500_000);
    expect(s.expense).toBe(155_000);
    expect(s.net).toBe(345_000);
    expect(s.expenseByCategory).toEqual({ food: 55_000, rent: 100_000 });
    expect(Object.values(s.incomeByCategory)).toEqual([500_000]);
    expect(s.byDay).toEqual({
      "2026-12-01": { income: 0, expense: 55_000 },
      "2026-12-15": { income: 500_000, expense: 100_000 },
    });
  });
  it("is zero for an empty month", () => {
    expect(monthSummary(txns, "2026-10")).toEqual({ income: 0, expense: 0, net: 0, expenseByCategory: {}, incomeByCategory: {}, byDay: {} });
  });
});

describe("monthlyTotals", () => {
  it("returns one entry per month in order, zeros when empty", () => {
    expect(monthlyTotals(txns, ["2026-11", "2026-10", "2026-12"])).toEqual([
      { month: "2026-11", income: 0, expense: 999 },
      { month: "2026-10", income: 0, expense: 0 },
      { month: "2026-12", income: 500_000, expense: 155_000 },
    ]);
  });
});

describe("budgetStatus", () => {
  it("thresholds", () => {
    expect(budgetStatus(799_999, 1_000_000)).toBe("ok");
    expect(budgetStatus(800_000, 1_000_000)).toBe("warn");
    expect(budgetStatus(999_999, 1_000_000)).toBe("warn");
    expect(budgetStatus(1_000_000, 1_000_000)).toBe("over");
    expect(budgetStatus(5, null)).toBe("none");
    expect(budgetStatus(5, 0)).toBe("none");
  });
});

describe("categoryBudgets", () => {
  it("only budgeted categories, fullest first, with status", () => {
    const rows = categoryBudgets({ an: 2_550_000, xe: 100_000, khac: 999 }, [
      { categoryId: "an", budget: 3_000_000 },
      { categoryId: "xe", budget: 1_000_000 },
      { categoryId: "nha", budget: 500_000 },
    ]);
    expect(rows.map((r) => [r.categoryId, r.spent, r.percent, r.status])).toEqual([
      ["an", 2_550_000, 85, "warn"],
      ["xe", 100_000, 10, "ok"],
      ["nha", 0, 0, "ok"],
    ]);
  });
  it("over the budget", () => {
    expect(categoryBudgets({ an: 3_200_000 }, [{ categoryId: "an", budget: 3_000_000 }])[0]).toMatchObject({ status: "over", percent: 107 });
  });
});

describe("overallBudget", () => {
  it("is the sum of the category budgets once any is set", () => {
    expect(overallBudget([1_000_000, null, 2_500_000], 8_000_000)).toBe(3_500_000);
  });
  it("falls back to the typed-in budget when no category has one", () => {
    expect(overallBudget([null, null], 8_000_000)).toBe(8_000_000);
    expect(overallBudget([], null)).toBeNull();
  });
});

describe("unbudgetedSpend", () => {
  it("keeps spent categories without a budget, largest first", () => {
    expect(unbudgetedSpend({ an: 100, vui: 50, xe: 0, mua: 80 }, ["an"])).toEqual([
      { categoryId: "mua", spent: 80 },
      { categoryId: "vui", spent: 50 },
    ]);
  });
});

describe("budgetAlertText", () => {
  const short = (n: number) => `${n / 1000}k`;
  it("warns at 80%, flags the overrun, stays quiet otherwise", () => {
    expect(budgetAlertText("Ăn uống", 850_000, 1_000_000, short)).toBe("Ăn uống: đã dùng 85% ngân sách tháng");
    expect(budgetAlertText("Ăn uống", 1_120_000, 1_000_000, short)).toBe("Ăn uống vượt ngân sách 120k");
    expect(budgetAlertText("Ăn uống", 500_000, 1_000_000, short)).toBeNull();
    expect(budgetAlertText("Ăn uống", 500_000, null, short)).toBeNull();
  });
});
