import { describe, expect, it } from "vitest";
import { editableWithEvents } from "./editable";
import type { StoredDebt } from "./loadDebts";

const ev = { id: "e", kind: "payment", onDate: "2026-02-01", amount: 300, interestPart: 0, principalPart: 300, note: "", createdAt: "", cash: false };
const debt = (rateBp: number, events = [ev]) =>
  ({ terms: { principal: 1000, rateBp, startDate: "2026-01-01" }, events }) as unknown as StoredDebt;
const same = { principal: 1000, rateBp: 0, startDate: "2026-01-01" };

describe("editableWithEvents", () => {
  it("is free without payments", () => expect(editableWithEvents(debt(500, []), { ...same, rateBp: 100, principal: 5 })).toBeNull());
  it("lets a no-interest debt change principal and start", () => {
    expect(editableWithEvents(debt(0), { ...same, principal: 800 })).toBeNull();
    expect(editableWithEvents(debt(0), { ...same, principal: 200 })).toMatch(/nhỏ hơn/);
    expect(editableWithEvents(debt(0), { ...same, startDate: "2026-03-01" })).toMatch(/sau lần trả đầu/);
  });
  it("locks rate, principal and start once interest debt has payments", () => {
    expect(editableWithEvents(debt(0), { ...same, rateBp: 100 })).toMatch(/lãi suất/);
    expect(editableWithEvents(debt(200), { ...same, rateBp: 200, principal: 900 })).toMatch(/chỉ sửa được ghi chú/);
    expect(editableWithEvents(debt(200), { ...same, rateBp: 200 })).toBeNull();
  });
});
