import { describe, expect, it } from "vitest";
import { surplusAfter } from "./surplus";

const totals = { income: 10_000_000, expense: 4_000_000, pending: 0, past: false };
const m = "2026-12";

describe("surplusAfter", () => {
  it("adds income", () => {
    expect(surplusAfter({ month: m, totals, entry: { kind: "income", amount: 500_000, date: "2026-12-10" } })).toEqual({
      before: 6_000_000,
      after: 6_500_000,
      pending: 0,
    });
  });
  it("subtracts expense", () => {
    expect(surplusAfter({ month: m, totals, entry: { kind: "expense", amount: 525_000, date: "2026-12-10" } })?.after).toBe(5_475_000);
  });
  it("edit does not double count the old amount", () => {
    const prev = { kind: "expense" as const, amount: 100_000, date: "2026-12-05" };
    const r = surplusAfter({ month: m, totals, entry: { ...prev, amount: 150_000 }, previous: prev });
    expect(r).toEqual({ before: 6_000_000, after: 5_950_000, pending: 0 });
  });
  it("edit moved from another month only adds to the new month", () => {
    const prev = { kind: "expense" as const, amount: 100_000, date: "2026-11-05" };
    expect(surplusAfter({ month: m, totals, entry: { ...prev, date: "2026-12-05" }, previous: prev })?.after).toBe(5_900_000);
  });
  it("can go negative", () => {
    expect(surplusAfter({ month: m, totals, entry: { kind: "expense", amount: 7_000_000, date: "2026-12-10" } })?.after).toBe(-1_000_000);
  });
  it("ignores loans", () => {
    expect(surplusAfter({ month: m, totals, entry: null })).toBeNull();
  });
  it("month with no data", () => {
    expect(
      surplusAfter({ month: "2027-01", totals: { income: 0, expense: 0, pending: 0, past: false }, entry: { kind: "income", amount: 1_000, date: "2027-01-02" } }),
    ).toEqual({ before: 0, after: 1_000, pending: 0 });
  });
  it("subtracts recurring expenses not yet posted, but keeps 'before' as the running balance", () => {
    const t = { ...totals, pending: 2_500_000 };
    expect(surplusAfter({ month: m, totals: t, entry: { kind: "income", amount: 15_000_000, date: "2026-12-01" } })).toEqual({
      before: 6_000_000,
      after: 18_500_000,
      pending: 2_500_000,
    });
  });
});
