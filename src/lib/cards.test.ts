import { describe, expect, it } from "vitest";
import { cardPhrase, cardSummaries, purchaseEdit, dueReminders, nextDueDate, purchaseEditBlocked, upcomingCharge, upcomingText, type Card, type CardSummary } from "./cards";
import type { StoredDebt } from "./debt/loadDebts";

describe("nextDueDate", () => {
  it("is this month's day when it is still ahead", () => {
    expect(nextDueDate(20, "2026-12-17")).toBe("2026-12-20");
  });
  it("moves to next month once the day has passed", () => {
    expect(nextDueDate(10, "2026-12-17")).toBe("2027-01-10");
  });
  it("is today on the day itself", () => {
    expect(nextDueDate(17, "2026-12-17")).toBe("2026-12-17");
  });
  it("clamps to the end of a short month", () => {
    expect(nextDueDate(31, "2027-02-03")).toBe("2027-02-28");
    expect(nextDueDate(30, "2028-02-01")).toBe("2028-02-29");
    expect(nextDueDate(31, "2027-04-30")).toBe("2027-04-30");
  });
  it("clamps next month too when this month's day has passed", () => {
    expect(nextDueDate(31, "2027-01-31")).toBe("2027-01-31");
    expect(nextDueDate(30, "2027-01-31")).toBe("2027-02-28");
  });
});

const card = (id: string, name: string, dueDay: number | null, createdAt = "2026-12-01T00:00:00Z"): Card => ({
  id,
  name,
  dueDay,
  lateRateBp: 0,
  createdAt,
});

const debt = (id: string, cardId: string | null, principal: number, paid = 0): StoredDebt => ({
  id,
  person: "x",
  direction: "borrowed",
  note: "",
  createdAt: "2026-12-01T00:00:00Z",
  cardId,
  purchaseTransactionId: null,
  cash: false,
  terms: { principal, rateBp: 0, startDate: "2026-12-01" },
  events: paid
    ? [{ id: `e-${id}`, kind: "payment", onDate: "2026-12-02", amount: paid, interestPart: 0, principalPart: paid, note: "", createdAt: "2026-12-02T00:00:00Z", cash: false }]
    : [],
});

describe("cardSummaries", () => {
  it("adds up a card's open debts", () => {
    const [s] = cardSummaries([card("sp", "SPaylater", null)], [debt("a", "sp", 950_940), debt("b", "sp", 503_025)], "2026-12-17");
    expect(s.owed).toBe(1_453_965);
    expect(s.openDebtIds).toEqual(["a", "b"]);
    expect(s.nextDue).toBeNull();
  });
  it("leaves out closed debts and other cards' debts", () => {
    const [s] = cardSummaries(
      [card("sp", "SPaylater", 10)],
      [debt("a", "sp", 100_000, 100_000), debt("b", "hs", 200_000), debt("c", null, 300_000), debt("d", "sp", 50_000)],
      "2026-12-17",
    );
    expect(s.owed).toBe(50_000);
    expect(s.openDebtIds).toEqual(["d"]);
    expect(s.nextDue).toBe("2027-01-10");
  });
  it("keeps cards in creation order", () => {
    const out = cardSummaries([card("b", "B", null, "2026-12-02T00:00:00Z"), card("a", "A", null, "2026-12-01T00:00:00Z")], [], "2026-12-17");
    expect(out.map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("dueReminders", () => {
  const s = (over: Partial<CardSummary>): CardSummary => ({
    ...card("hs", "HSBC", 10),
    owed: 1_204_384,
    nextDue: null,
    openDebtIds: ["x"],
    ...over,
  });
  it("reminds three days before the due date", () => {
    expect(dueReminders([s({})], "2027-01-07")).toEqual([{ cardId: "hs", name: "HSBC", dueDate: "2027-01-10", owed: 1_204_384 }]);
  });
  it("is quiet four days before", () => {
    expect(dueReminders([s({})], "2027-01-06")).toEqual([]);
  });
  it("still reminds on the due date itself", () => {
    expect(dueReminders([s({})], "2027-01-10")).toHaveLength(1);
  });
  it("is quiet when nothing is owed or there is no due day", () => {
    expect(dueReminders([s({ owed: 0 })], "2027-01-08")).toEqual([]);
    expect(dueReminders([s({ dueDay: null })], "2027-01-08")).toEqual([]);
  });
});

describe("purchaseEditBlocked", () => {
  it("refuses an amount change once the purchase has a payment", () => {
    expect(purchaseEditBlocked(1, { amount: true })).toBe(true);
    expect(purchaseEditBlocked(1, { date: true })).toBe(true);
    expect(purchaseEditBlocked(1, { card: true })).toBe(true);
    expect(purchaseEditBlocked(1, { delete: true })).toBe(true);
  });
  it("allows a note-only change after a payment", () => {
    expect(purchaseEditBlocked(1, {})).toBe(false);
  });
  it("allows anything before the first payment", () => {
    expect(purchaseEditBlocked(0, { delete: true })).toBe(false);
    expect(purchaseEditBlocked(0, { amount: true, card: true })).toBe(false);
  });
});

describe("cardPhrase", () => {
  it("adds 'thẻ' unless the name already starts with it", () => {
    expect(cardPhrase("HSBC")).toBe("thẻ HSBC");
    expect(cardPhrase(" Thẻ tín dụng ")).toBe("Thẻ tín dụng");
    expect(cardPhrase("Thẻtín")).toBe("thẻ Thẻtín");
  });
});

describe("purchaseEdit", () => {
  const current = { amount: 500_000, date: "2026-12-10" };
  it("after Xoá thẻ, a paid purchase (no card left) still takes a note-only edit", () => {
    const link = { cardId: null, cardName: "SPaylater", events: 1 };
    expect(purchaseEdit(link, current, { kind: "expense", amount: 500_000, date: "2026-12-10" })).toEqual({ ok: true, newCard: null, change: { amount: false, date: false, card: false } });
  });
  it("refuses an amount change on it, naming the card it was bought with", () => {
    const link = { cardId: null, cardName: "SPaylater", events: 1 };
    expect(purchaseEdit(link, current, { kind: "expense", amount: 600_000, date: "2026-12-10" })).toEqual({
      ok: false,
      error: "Món này đã trả một phần qua thẻ SPaylater. Xoá lần trả trong thẻ trước.",
    });
  });
  it("moves an unpaid purchase to another card, or back to Tài khoản (null), or drops it for income", () => {
    const link = { cardId: "a", cardName: "HSBC", events: 0 };
    expect(purchaseEdit(link, current, { kind: "expense", amount: 500_000, date: "2026-12-10", cardId: "b" })).toMatchObject({ ok: true, newCard: "b", change: { card: true } });
    expect(purchaseEdit(link, current, { kind: "expense", amount: 500_000, date: "2026-12-10", cardId: null })).toMatchObject({ ok: true, newCard: null, change: { card: true } });
    expect(purchaseEdit(link, current, { kind: "income", amount: 500_000, date: "2026-12-10" })).toMatchObject({ ok: true, newCard: null, change: { card: true } });
    expect(purchaseEdit(link, current, { kind: "expense", amount: 500_000, date: "2026-12-10" })).toMatchObject({ ok: true, newCard: "a", change: { card: false } });
  });
  it("puts a plain expense on a card", () => {
    expect(purchaseEdit(null, current, { kind: "expense", amount: 500_000, date: "2026-12-10", cardId: "a" })).toMatchObject({ ok: true, newCard: "a", change: { card: true } });
  });
});

describe("upcomingCharge", () => {
  const s = (owed: number, nextDue: string | null): CardSummary => ({ ...card("x", "x", 10), owed, nextDue, openDebtIds: [] });
  it("adds what every card owes, with the nearest due date", () => {
    expect(upcomingCharge([s(300_000, "2027-01-10"), s(200_000, "2027-01-05"), s(0, "2026-12-20")])).toEqual({ amount: 500_000, due: "2027-01-05" });
  });
  it("is null when nothing is owed", () => {
    expect(upcomingCharge([s(0, "2027-01-10")])).toBeNull();
  });
  it("reads as one line", () => {
    expect(upcomingText({ amount: 500_000, due: "2027-01-05" })).toBe("Đang nợ 500.000đ · hạn 05/01");
    expect(upcomingText({ amount: 500_000, due: null })).toBe("Đang nợ 500.000đ");
  });
});
