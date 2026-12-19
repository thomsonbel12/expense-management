import { describe, expect, it } from "vitest";
import { bookView } from "./book";
import { planWaiver } from "@/lib/entries/commit";
import { DebtError } from "./debt";
import type { DebtEvent, DebtTerms } from "./debt";

type D = { id: string; direction: "lent" | "borrowed"; person: string; terms: DebtTerms; events: DebtEvent[]; createdAt: string };

const debt = (id: string, direction: D["direction"], principal: number, rateBp: number, createdAt: string, events: DebtEvent[] = []): D => ({
  id,
  direction,
  person: id,
  terms: { principal, rateBp, startDate: "2026-01-01" },
  events,
  createdAt,
});
const payAll = (amount: number): DebtEvent => ({ kind: "payment", onDate: "2026-01-01", amount, interestPart: 0, principalPart: amount });

describe("bookView with cards", () => {
  it("keeps a card's debts out of Đi mượn but in the total", () => {
    const onCard = { ...debt("k", "borrowed", 400_000, 0, "2026-01-05T00:00:00Z"), cardId: "card-1" };
    const view = bookView([debt("b", "borrowed", 700_000, 0, "2026-01-02T00:00:00Z"), onCard], "2026-01-01");
    expect(view.borrowed.map((r) => r.id)).toEqual(["b"]);
    expect(view.closedBorrowed).toEqual([]);
    expect(view.totalIOwe).toBe(1_100_000);
  });
});

describe("bookView", () => {
  const debts = [
    debt("c", "lent", 3_000_000, 0, "2026-01-03T00:00:00Z"),
    debt("a", "lent", 1_000_000, 200, "2026-01-01T00:00:00Z"),
    debt("x", "lent", 500_000, 0, "2026-01-02T00:00:00Z", [payAll(500_000)]),
    debt("b", "borrowed", 700_000, 0, "2026-01-02T00:00:00Z"),
    debt("y", "borrowed", 200_000, 0, "2026-01-04T00:00:00Z", [payAll(200_000)]),
  ];
  const view = bookView(debts, "2026-01-01");

  it("splits by direction and closed status", () => {
    expect(view.lent.map((r) => r.id)).toEqual(["a", "c"]);
    expect(view.borrowed.map((r) => r.id)).toEqual(["b"]);
    expect(view.closedLent.map((r) => r.id)).toEqual(["x"]);
    expect(view.closedBorrowed.map((r) => r.id)).toEqual(["y"]);
  });

  it("sorts open lists by creation time ascending", () => {
    expect(view.lent.map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("totals equal the sums of totalOwed", () => {
    expect(view.totalOwedToMe).toBe(view.lent.reduce((s, r) => s + r.totalOwed, 0));
    expect(view.totalIOwe).toBe(view.borrowed.reduce((s, r) => s + r.totalOwed, 0));
    expect(view.totalOwedToMe).toBe(4_000_000);
    expect(view.totalIOwe).toBe(700_000);
  });

  it("rows carry principal, running interest and rate percent", () => {
    const later = bookView(debts, "2026-02-01");
    const a = later.lent.find((r) => r.id === "a")!;
    expect(a).toMatchObject({ principal: 1_000_000, runningInterest: 20_000, ratePercent: 2, totalOwed: 1_020_000 });
  });
});

describe("planWaiver", () => {
  const terms: DebtTerms = { principal: 1_000_000, rateBp: 200, startDate: "2026-01-01" };
  it("plans an adjustment event with no interest transaction", () => {
    const plan = planWaiver({ id: "d", terms, events: [] }, "2026-02-01", { interest: 20_000, principal: 100_000 }, " bỏ ");
    expect(plan.inserts.debtEvents).toEqual([
      {
        debt_id: "d",
        kind: "adjustment",
        on_date: "2026-02-01",
        amount: 120_000,
        interest_part: 20_000,
        principal_part: 100_000,
        note: "bỏ",
        cash: false,
        interest_transaction: null,
      },
    ]);
  });
  it("refuses waiving more than is owed, with the cap", () => {
    try {
      planWaiver({ id: "d", terms, events: [] }, "2026-02-01", { interest: 30_000, principal: 0 }, "");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DebtError);
      expect((e as DebtError).code).toBe("OVER_WAIVE");
      expect((e as DebtError).owed).toBe(20_000);
    }
  });
});

describe("bookView with Giữ hộ", () => {
  it("lists held money on its own, out of Mình nợ họ", () => {
    const v = bookView(
      [
        { ...debt("h1", "borrowed", 500_000, 0, "2026-01-01T00:00:00Z"), held: true },
        { ...debt("h2", "borrowed", 200_000, 0, "2026-01-02T00:00:00Z", [payAll(200_000)]), held: true },
        debt("b1", "borrowed", 1_000_000, 0, "2026-01-03T00:00:00Z"),
      ],
      "2026-12-19",
    );
    expect(v.held.map((r) => r.id)).toEqual(["h1"]);
    expect(v.closedHeld.map((r) => r.id)).toEqual(["h2"]);
    expect(v.totalHeld).toBe(500_000);
    expect(v.borrowed.map((r) => r.id)).toEqual(["b1"]);
    expect(v.totalIOwe).toBe(1_000_000);
  });
});
