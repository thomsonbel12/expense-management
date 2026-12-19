import { describe, expect, it } from "vitest";
import { debtCashRows, savingsCashRows } from "./cash-rows";
import type { StoredDebt } from "./loadDebts";

const debt = (over: Partial<StoredDebt>): StoredDebt => ({
  id: "d1",
  person: "Tuấn",
  direction: "lent",
  terms: { principal: 12_000, rateBp: 0, startDate: "2026-12-18" },
  events: [],
  note: "",
  createdAt: "2026-12-18T01:00:00Z",
  cardId: null,
  purchaseTransactionId: null,
  cash: false,
  ...over,
});
const pay = (id: string, onDate: string, principalPart: number, cash: boolean) => ({
  id,
  kind: "payment" as const,
  onDate,
  amount: principalPart,
  interestPart: 0,
  principalPart,
  note: "",
  createdAt: `${onDate}T02:00:00Z`,
  cash,
});

describe("debtCashRows", () => {
  it("lists only what went through the account: the opening and cash payments", () => {
    const rows = debtCashRows([debt({ cash: true, events: [pay("p1", "2026-12-19", 5_000, false), pay("p2", "2026-12-20", 7_000, true)] })]);
    expect(rows).toEqual([
      { key: "open-d1", href: "/so-no/d1", caption: "Sổ nợ, không tính vào thu chi", occurredOn: "2026-12-18", label: "Cho Tuấn mượn", amount: 12_000, inflow: false },
      { key: "p2", href: "/so-no/d1", caption: "Sổ nợ, không tính vào thu chi", occurredOn: "2026-12-20", label: "Tuấn trả", amount: 7_000, inflow: true },
    ]);
  });
  it("borrowing reads the other way round", () => {
    const rows = debtCashRows([debt({ direction: "borrowed", cash: true, events: [pay("p1", "2026-12-19", 5_000, true)] })]);
    expect(rows.map((r) => [r.label, r.inflow])).toEqual([
      ["Mượn Tuấn", true],
      ["Trả Tuấn", false],
    ]);
  });
  it("nothing flagged, nothing listed", () => {
    expect(debtCashRows([debt({ events: [pay("p1", "2026-12-19", 5_000, false)] })])).toEqual([]);
  });
});

describe("savingsCashRows", () => {
  it("lists deposits as leaving the account and withdrawals as coming back; interest stays out", () => {
    const names = new Map([["s1", "Túi Thần Tài"]]);
    const rows = savingsCashRows(
      [
        { id: "m1", walletId: "s1", direction: "deposit", amount: 5_000, occurredOn: "2026-12-18", note: "" },
        { id: "m2", walletId: "s1", direction: "withdraw", amount: 2_000, occurredOn: "2026-12-19", note: "Rút ruột công trình" },
        { id: "m3", walletId: "s1", direction: "interest", amount: 30, occurredOn: "2026-12-19" },
      ],
      names,
    );
    expect(rows.map((r) => [r.label, r.amount, r.inflow, r.caption])).toEqual([
      ["Gửi vào Túi Thần Tài", 5_000, false, "Tiết kiệm, không tính vào thu chi"],
      ["Rút từ Túi Thần Tài", 2_000, true, "Rút ruột công trình, không tính vào thu chi"],
    ]);
  });
});
