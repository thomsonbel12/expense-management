import { describe, expect, it } from "vitest";
import { DebtError, replay, snapshot } from "@/lib/debt/debt";
import { monthOf } from "@/lib/dates";
import { DemoSeedSchema, buildDemoSeed, type DemoSeed } from "./seed";

const SYSTEM_KEYS = {
  expense: ["an_uong", "di_lai", "mua_sam", "nha_o", "dien_nuoc", "gia_dinh", "giai_tri", "suc_khoe", "hoc_tap", "lai_di_vay", "khac_chi"],
  income: ["luong", "lai_tiet_kiem", "lai_cho_muon", "thuong", "khac_thu"],
};

/** First day of the month two months before `today`'s month. */
function windowStart(today: string): string {
  const [y, m] = today.split("-").map(Number);
  const total = y * 12 + (m - 1) - 2;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

function allDates(seed: DemoSeed): string[] {
  return [
    ...seed.transactions.map((t) => t.occurred_on),
    ...seed.debts.map((d) => d.start_date),
    ...seed.debtEvents.flatMap((e) => [e.on_date, ...(e.interest_transaction ? [e.interest_transaction.occurred_on] : [])]),
  ];
}

function expenseInMonth(seed: DemoSeed, month: string): number {
  const plain = seed.transactions.filter((t) => t.kind === "expense" && monthOf(t.occurred_on) === month);
  const interest = seed.debtEvents
    .map((e) => e.interest_transaction)
    .filter((t) => t !== null && t.kind === "expense" && monthOf(t.occurred_on) === month);
  return [...plain, ...interest].reduce((s, t) => s + t!.amount, 0);
}

// month starts, mid-months, month ends, a leap day, a 31st, a year turn
const TODAYS = ["2026-12-16", "2026-12-01", "2027-01-01", "2026-03-31", "2028-02-29", "2026-10-04", "2026-07-31"];

describe("buildDemoSeed", () => {
  it("is deterministic for the same today", () => {
    expect(buildDemoSeed("2026-12-16")).toEqual(buildDemoSeed("2026-12-16"));
    expect(JSON.stringify(buildDemoSeed("2027-01-01"))).toBe(JSON.stringify(buildDemoSeed("2027-01-01")));
  });

  it("differs for different days (data moves with today)", () => {
    expect(buildDemoSeed("2026-12-16")).not.toEqual(buildDemoSeed("2026-12-17"));
  });

  it.each(TODAYS)("keeps every date within the current and two previous months and ≤ today (%s)", (today) => {
    const start = windowStart(today);
    for (const d of allDates(buildDemoSeed(today))) {
      expect(d >= start, `${d} ≥ ${start}`).toBe(true);
      expect(d <= today, `${d} ≤ ${today}`).toBe(true);
    }
  });

  it.each(TODAYS)("replays every debt's events without DebtError and never goes negative (%s)", (today) => {
    const seed = buildDemoSeed(today);
    for (const debt of seed.debts) {
      const terms = { principal: debt.principal, rateBp: debt.rate_bp, startDate: debt.start_date };
      const events = seed.debtEvents
        .filter((e) => e.debt_ref === debt.ref)
        .map((e) => ({ kind: e.kind, onDate: e.on_date, amount: e.amount, interestPart: e.interest_part, principalPart: e.principal_part }));
      let state;
      try {
        state = replay(terms, events);
      } catch (e) {
        expect.fail(`${debt.person}: ${e instanceof DebtError ? e.code : String(e)}`);
      }
      expect(state.principal).toBeGreaterThanOrEqual(0);
      expect(state.unpaidInterest).toBeGreaterThanOrEqual(0);
      for (const e of events) expect(e.onDate >= debt.start_date).toBe(true);
      // person debts stay open so Sổ nợ has something to show; a card purchase may be paid off
      if (!debt.card_ref) expect(snapshot(terms, events, today).totalOwed).toBeGreaterThan(0);
    }
  });

  it.each(TODAYS)("keeps the current month's expenses under budget × 1.2 (%s)", (today) => {
    const seed = buildDemoSeed(today);
    expect(expenseInMonth(seed, monthOf(today))).toBeLessThan(seed.profile.monthly_budget * 1.2);
  });

  it.each(TODAYS)("passes the seed schema and refers only to system category keys of the right kind (%s)", (today) => {
    const seed = buildDemoSeed(today);
    expect(DemoSeedSchema.parse(JSON.parse(JSON.stringify(seed)))).toEqual(seed);
    const rows = [
      ...seed.transactions,
      ...seed.recurringItems,
      ...seed.debtEvents.flatMap((e) => (e.interest_transaction ? [e.interest_transaction] : [])),
    ];
    for (const r of rows) expect(SYSTEM_KEYS[r.kind]).toContain(r.category_key);
    for (const r of rows) expect(Number.isInteger(r.amount) && r.amount > 0).toBe(true);
  });

  it("links refs consistently", () => {
    const seed = buildDemoSeed("2026-12-16");
    const debtRefs = new Set(seed.debts.map((d) => d.ref));
    const itemRefs = new Set(seed.recurringItems.map((r) => r.ref));
    expect(debtRefs.size).toBe(seed.debts.length);
    expect(itemRefs.size).toBe(seed.recurringItems.length);
    for (const e of seed.debtEvents) expect(debtRefs.has(e.debt_ref)).toBe(true);
    for (const t of seed.transactions) if (t.recurring_item_ref) expect(itemRefs.has(t.recurring_item_ref)).toBe(true);
  });

  it("has the promised content: budget 8tr, salary, rent as a recurring item, family, savings interest, three debts", () => {
    const today = "2026-12-16";
    const seed = buildDemoSeed(today);
    expect(seed.profile.monthly_budget).toBe(8_000_000);

    const rent = seed.recurringItems.find((r) => r.category_key === "nha_o");
    expect(rent).toMatchObject({ kind: "expense", amount: 2_500_000, day_of_month: 10, active: true });
    const salary = seed.transactions.filter((t) => t.category_key === "luong");
    expect(salary.map((t) => t.occurred_on)).toEqual(["2026-10-05", "2026-11-05", "2026-12-05"]);
    expect(salary.every((t) => t.amount === 12_000_000)).toBe(true);
    expect(seed.transactions.filter((t) => t.category_key === "nha_o").map((t) => t.occurred_on)).toEqual([
      "2026-10-10",
      "2026-11-10",
      "2026-12-10",
    ]);
    expect(seed.transactions.filter((t) => t.category_key === "gia_dinh").every((t) => t.amount === 2_000_000)).toBe(true);
    expect(seed.transactions.filter((t) => t.category_key === "gia_dinh")).toHaveLength(3);
    expect(seed.transactions.some((t) => t.category_key === "lai_tiet_kiem")).toBe(true);
    for (const key of ["an_uong", "di_lai", "mua_sam"]) {
      expect(seed.transactions.some((t) => t.category_key === key && monthOf(t.occurred_on) === "2026-12")).toBe(true);
    }

    const lent = seed.debts.filter((d) => d.direction === "lent");
    expect(lent).toHaveLength(2);
    const withInterest = lent.find((d) => d.rate_bp === 200)!;
    const interestFree = lent.find((d) => d.rate_bp === 0)!;
    expect(withInterest).toBeDefined();
    expect(interestFree).toBeDefined();
    const partial = seed.debtEvents.filter((e) => e.debt_ref === withInterest.ref);
    expect(partial.length).toBeGreaterThan(0);
    expect(partial[0].interest_part).toBeGreaterThan(0);
    expect(partial[0].principal_part).toBeGreaterThan(0);
    expect(partial[0].interest_transaction).toMatchObject({
      kind: "income",
      category_key: "lai_cho_muon",
      amount: partial[0].interest_part,
    });
    expect(seed.debts.filter((d) => d.direction === "borrowed" && !d.card_ref)).toHaveLength(1);
  });

  it("has a card (Thẻ tín dụng, due on the 10th) with two purchases linked to their expenses and one payment", () => {
    const seed = buildDemoSeed("2026-12-16");
    expect(seed.cards).toEqual([{ ref: "the", name: "Thẻ tín dụng", due_day: 10, late_rate_bp: 0 }]);
    const purchases = seed.debts.filter((d) => d.card_ref === "the");
    expect(purchases).toHaveLength(2);
    for (const d of purchases) {
      expect(d).toMatchObject({ direction: "borrowed", person: "Thẻ tín dụng", rate_bp: 0 });
      const txn = seed.transactions.find((t) => t.ref === d.purchase_txn_ref)!;
      expect(txn).toMatchObject({ kind: "expense", amount: d.principal, occurred_on: d.start_date });
    }
    const paid = seed.debtEvents.filter((e) => purchases.some((d) => d.ref === e.debt_ref));
    expect(paid).toHaveLength(1);
    expect(paid[0]).toMatchObject({ kind: "payment", interest_part: 0, interest_transaction: null });
    // the other debts stay outside the card
    expect(seed.debts.filter((d) => !d.card_ref)).toHaveLength(3);
    expect(DemoSeedSchema.parse(seed)).toBeTruthy();
  });

  it("logs a recurring item only once it is due this month", () => {
    const seed = buildDemoSeed("2026-12-07");
    expect(seed.transactions.filter((t) => t.category_key === "nha_o").map((t) => t.occurred_on)).toEqual(["2026-10-10", "2026-11-10"]);
    expect(seed.transactions.filter((t) => t.category_key === "luong").map((t) => t.occurred_on)).toEqual([
      "2026-10-05",
      "2026-11-05",
      "2026-12-05",
    ]);
  });
});
