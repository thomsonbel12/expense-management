import { describe, expect, it } from "vitest";
import { monthFacts } from "./month-facts";

describe("monthFacts", () => {
  const base = {
    month: "2026-12",
    daysPassed: 18,
    daysInMonth: 31,
    income: 15_000_000,
    expense: 6_000_000,
    prevExpense: 5_000_000,
    categories: [
      { name: "Ăn uống", amount: 3_000_000 },
      { name: "Đi lại", amount: 1_500_000 },
    ],
    budgets: [{ name: "Ăn uống", spent: 3_000_000, budget: 2_500_000 }],
  };

  it("lists the month's totals, categories and budgets", () => {
    const text = monthFacts(base);
    expect(text).toContain("Tháng 12/2026, đã qua 18/31 ngày");
    expect(text).toContain("Thu: 15.000.000đ");
    expect(text).toContain("Chi: 6.000.000đ");
    expect(text).toContain("Còn lại: 9.000.000đ");
    expect(text).toContain("Tháng trước chi: 5.000.000đ");
    expect(text).toContain("- Ăn uống: 3.000.000đ (50%)");
    expect(text).toContain("- Ăn uống: đã chi 3.000.000đ / ngân sách 2.500.000đ");
  });

  it("names spending outside the budgets", () => {
    expect(monthFacts({ ...base, outside: [{ name: "Đi lại", amount: 1_500_000 }] })).toContain("Ngoài ngân sách: Đi lại 1.500.000đ");
  });

  it("leaves out empty sections", () => {
    const text = monthFacts({ ...base, prevExpense: 0, budgets: [] });
    expect(text).not.toContain("Tháng trước");
    expect(text).not.toContain("Ngân sách");
  });
});
