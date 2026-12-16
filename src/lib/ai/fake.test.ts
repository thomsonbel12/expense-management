import { describe, expect, it } from "vitest";
import { createFakeParser } from "./fake";
import type { ParseContext } from "./schema";

const ctx: ParseContext = {
  today: "2026-12-16",
  categories: [
    { name: "Ăn uống", kind: "expense" },
    { name: "Lương", kind: "income" },
  ],
  openDebtPeople: ["Tuấn"],
};
const parse = (text: string) => createFakeParser().parse({ text }, ctx);

describe("fake parser", () => {
  it("expense", async () => {
    expect(await parse("trà sữa 35k")).toMatchObject({
      type: "transaction", kind: "expense", categoryName: "Ăn uống",
      amount: 35000, note: "Trà sữa", date: "2026-12-16",
    });
  });
  it("income", async () => {
    expect(await parse("lương 12tr")).toMatchObject({
      type: "transaction", kind: "income", categoryName: "Lương", amount: 12_000_000,
    });
  });
  it("loan opened", async () => {
    expect(await parse("cho Tuấn mượn 2tr lãi 2%")).toMatchObject({
      type: "debt_open", direction: "lent", person: "Tuấn",
      amount: 2_000_000, monthlyRatePercent: 2,
    });
  });
  it("repayment", async () => {
    expect(await parse("Tuấn trả 500k")).toMatchObject({
      type: "debt_payment", person: "Tuấn", amount: 500_000,
    });
  });
  it("unclear", async () => {
    expect((await parse("xin chào")).type).toBe("unclear");
  });
});

describe("fake parser: housing", () => {
  const withHousing: ParseContext = { ...ctx, categories: [...ctx.categories, { name: "Nhà ở", kind: "expense" }] };
  const parseH = (text: string) => createFakeParser().parse({ text }, withHousing);

  it.each(["tiền trọ 2tr5", "tiền nhà 3tr", "thuê nhà 4tr", "Tiền Trọ tháng 12 2tr"])("%s → Nhà ở", async (text) => {
    expect(await parseH(text)).toMatchObject({ type: "transaction", kind: "expense", categoryName: "Nhà ở" });
  });

  it("other spending stays Ăn uống", async () => {
    expect(await parseH("bánh mì 20k")).toMatchObject({ categoryName: "Ăn uống" });
  });
});
