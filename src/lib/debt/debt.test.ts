import { describe, it, expect } from "vitest";
import { initialState, splitPayment, applyWaiver, snapshot, allocatePayment, replay, type DebtEvent } from "./debt";

const terms = { principal: 2_000_000, rateBp: 200, startDate: "2026-01-01" };

describe("debt engine", () => {
  it("spec example", () => {
    const r = splitPayment(initialState(terms), 200, "2026-02-01", 500_000);
    expect([r.interestPart, r.principalPart, r.next.principal]).toEqual([40_000, 460_000, 1_540_000]);
  });
  it("underpayment carries interest without compounding", () => {
    const a = splitPayment(initialState(terms), 200, "2026-02-01", 10_000);
    expect([a.interestPart, a.principalPart, a.next.unpaidInterest]).toEqual([10_000, 0, 30_000]);
    const b = splitPayment(a.next, 200, "2026-03-01", 100_000);
    expect([b.interestPart, b.principalPart]).toEqual([70_000, 30_000]);
  });
  it("refuses overpay with owed amount", () => {
    expect(() => splitPayment(initialState(terms), 200, "2026-02-01", 2_100_000)).toThrow(expect.objectContaining({ code: "OVERPAY", owed: 2_040_000 }));
  });
  it("exact payoff closes", () => {
    const s = snapshot(terms, [{ kind: "payment", onDate: "2026-02-01", amount: 2_040_000, interestPart: 40_000, principalPart: 2_000_000 }], "2026-05-01");
    expect(s).toMatchObject({ principal: 0, totalOwed: 0, status: "closed" });
  });
  it("refuses backdated and non-positive", () => {
    const { next } = splitPayment(initialState(terms), 200, "2026-02-01", 100_000);
    expect(() => splitPayment(next, 200, "2026-01-15", 10_000)).toThrow(expect.objectContaining({ code: "BACKDATED" }));
    expect(() => splitPayment(initialState(terms), 200, "2025-12-31", 10_000)).toThrow(expect.objectContaining({ code: "BACKDATED" }));
    expect(() => splitPayment(initialState(terms), 200, "2026-02-01", 0)).toThrow(expect.objectContaining({ code: "NON_POSITIVE" }));
  });
  it("waiver clears interest without cash", () => {
    const w = applyWaiver(initialState(terms), 200, "2026-02-01", { interest: 40_000, principal: 0 });
    expect(w.next).toMatchObject({ principal: 2_000_000, unpaidInterest: 0, lastDate: "2026-02-01" });
    expect(() => applyWaiver(initialState(terms), 200, "2026-02-01", { interest: 50_000, principal: 0 })).toThrow(expect.objectContaining({ code: "OVER_WAIVE" }));
  });
  it("running interest snapshot", () => {
    expect(snapshot(terms, [], "2026-01-16")).toMatchObject({ runningInterest: 20_000, totalOwed: 2_020_000, status: "open" });
  });
  it("allocates oldest first, spills over, refuses excess", () => {
    expect(allocatePayment([{ id: "a", owed: 300_000 }, { id: "b", owed: 1_000_000 }], 500_000)).toEqual([{ debtId: "a", amount: 300_000 }, { debtId: "b", amount: 200_000 }]);
    expect(() => allocatePayment([{ id: "a", owed: 300_000 }], 400_000)).toThrow(expect.objectContaining({ code: "OVERPAY", owed: 300_000 }));
  });
  it("replay matches step-by-step state using stored splits", () => {
    const a = splitPayment(initialState(terms), 200, "2026-02-01", 10_000);
    const b = splitPayment(a.next, 200, "2026-03-01", 100_000);
    const events: DebtEvent[] = [
      { kind: "payment", onDate: "2026-02-01", amount: 10_000, interestPart: a.interestPart, principalPart: a.principalPart },
      { kind: "payment", onDate: "2026-03-01", amount: 100_000, interestPart: b.interestPart, principalPart: b.principalPart },
    ];
    expect(replay(terms, events)).toEqual(b.next);
  });
  it("allows a payment on the same day as the last event", () => {
    const r = splitPayment(initialState(terms), 200, "2026-01-01", 100_000);
    expect([r.interestPart, r.principalPart, r.next.principal]).toEqual([0, 100_000, 1_900_000]);
  });
});
