import { describe, expect, it } from "vitest";
import { DebtError } from "@/lib/debt/debt";
import { assertNotAfterToday, EntryError, FUTURE_DATE_MESSAGE, normalizePerson, planCardPayment, planCommit, planWaiver, type OpenDebt } from "./commit";

const cats = { lai_cho_muon: "cat-lai-cho-muon", lai_di_vay: "cat-lai-di-vay" };

const tuan = (over: Partial<OpenDebt> = {}): OpenDebt => ({
  id: "debt-tuan",
  person: "Tuấn",
  direction: "lent",
  terms: { principal: 2_000_000, rateBp: 200, startDate: "2026-01-01" },
  events: [],
  ...over,
});

describe("planCommit", () => {
  it("transaction draft → one transaction", () => {
    const plan = planCommit(
      {
        type: "transaction",
        kind: "expense",
        categoryId: "cat-an-uong",
        amount: 35_000,
        date: "2026-12-16",
        note: "Trà sữa",
        source: "text",
      },
      [],
      cats,
    );
    expect(plan.inserts).toEqual({
      transactions: [
        {
          kind: "expense",
          category_id: "cat-an-uong",
          amount: 35_000,
          occurred_on: "2026-12-16",
          note: "Trà sữa",
          receipt_path: null,
          source: "text",
          recurring_item_id: null,
        },
      ],
    });
  });

  it("keeps receipt path and recurring item link", () => {
    const plan = planCommit(
      {
        type: "transaction",
        kind: "expense",
        categoryId: "c",
        amount: 3_000_000,
        date: "2026-12-05",
        note: "Tiền trọ",
        source: "recurring",
        recurringItemId: "rec-1",
        receiptPath: "u/r.jpg",
      },
      [],
      cats,
    );
    expect(plan.inserts.transactions?.[0]).toMatchObject({ recurring_item_id: "rec-1", receipt_path: "u/r.jpg", source: "recurring" });
  });

  it("debt_open → one debt, no transaction; rate percent becomes basis points", () => {
    const plan = planCommit(
      { type: "debt_open", direction: "lent", person: " Tuấn ", principal: 2_000_000, ratePercent: 2, date: "2026-12-16", note: "", cash: true },
      [],
      cats,
    );
    expect(plan.inserts).toEqual({
      debts: [{ direction: "lent", person: "Tuấn", principal: 2_000_000, rate_bp: 200, start_date: "2026-12-16", note: "", cash: true }],
    });
    expect(plan.inserts.transactions).toBeUndefined();
  });

  it("debt_open with fractional percent rounds to whole basis points", () => {
    const plan = planCommit(
      { type: "debt_open", direction: "borrowed", person: "Lan", principal: 1_000_000, ratePercent: 1.5, date: "2026-12-16", note: "", cash: true },
      [],
      cats,
    );
    expect(plan.inserts.debts?.[0].rate_bp).toBe(150);
  });

  it("debt_payment 500k one month later → event 40k/460k + interest income in lai_cho_muon", () => {
    const plan = planCommit(
      { type: "debt_payment", direction: "lent", person: "tuan", amount: 500_000, date: "2026-02-01", note: "", cash: true },
      [tuan()],
      cats,
    );
    expect(plan.inserts.debtEvents).toEqual([
      {
        debt_id: "debt-tuan",
        kind: "payment",
        on_date: "2026-02-01",
        amount: 500_000,
        interest_part: 40_000,
        principal_part: 460_000,
        note: "",
        cash: true,
        interest_transaction: {
          kind: "income",
          category_id: "cat-lai-cho-muon",
          amount: 40_000,
          occurred_on: "2026-02-01",
          note: "Lãi Tuấn trả",
          off_balance: false,
        },
      },
    ]);
    expect(plan.inserts.transactions).toBeUndefined();
    expect(plan.inserts.debts).toBeUndefined();
  });

  it("payment across two debts of the same person → two events, oldest first", () => {
    const older = tuan({ id: "old", terms: { principal: 300_000, rateBp: 0, startDate: "2026-01-01" } });
    const newer = tuan({ id: "new", person: "TUẤN", terms: { principal: 1_000_000, rateBp: 0, startDate: "2026-01-10" } });
    const other = tuan({ id: "lan", person: "Lan", terms: { principal: 5_000_000, rateBp: 0, startDate: "2025-01-01" } });
    const plan = planCommit(
      { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 500_000, date: "2026-02-01", note: "", cash: true },
      [newer, other, older],
      cats,
    );
    expect(plan.inserts.debtEvents?.map((e) => [e.debt_id, e.amount, e.principal_part])).toEqual([
      ["old", 300_000, 300_000],
      ["new", 200_000, 200_000],
    ]);
  });

  it("ignores same-name debts in the other direction", () => {
    const borrowed = tuan({ id: "b", direction: "borrowed", terms: { principal: 9_000_000, rateBp: 0, startDate: "2025-01-01" } });
    const plan = planCommit(
      { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 100_000, date: "2026-02-01", note: "", cash: true },
      [borrowed, tuan()],
      cats,
    );
    expect(plan.inserts.debtEvents?.map((e) => e.debt_id)).toEqual(["debt-tuan"]);
  });

  it("overpay → throws OVERPAY with the owed amount", () => {
    expect(() =>
      planCommit(
        { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 3_000_000, date: "2026-02-01", note: "", cash: true },
        [tuan()],
        cats,
      ),
    ).toThrow(expect.objectContaining({ code: "OVERPAY", owed: 2_040_000, message: "Tuấn chỉ còn nợ 2.040.000đ" }));
  });

  it("borrowed payment interest → expense in lai_di_vay", () => {
    const plan = planCommit(
      { type: "debt_payment", direction: "borrowed", person: "Tuấn", amount: 500_000, date: "2026-02-01", note: "", cash: true },
      [tuan({ direction: "borrowed" })],
      cats,
    );
    expect(plan.inserts.debtEvents?.[0].interest_transaction).toEqual({
      kind: "expense",
      category_id: "cat-lai-di-vay",
      amount: 40_000,
      occurred_on: "2026-02-01",
      note: "Lãi trả Tuấn",
      off_balance: false,
    });
  });

  it("zero-rate payment → event but no transaction", () => {
    const plan = planCommit(
      { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 500_000, date: "2026-02-01", note: "", cash: true },
      [tuan({ terms: { principal: 2_000_000, rateBp: 0, startDate: "2026-01-01" } })],
      cats,
    );
    expect(plan.inserts.debtEvents).toHaveLength(1);
    expect(plan.inserts.debtEvents?.[0]).toMatchObject({ interest_part: 0, principal_part: 500_000, interest_transaction: null });
  });

  it("skips closed debts and replays earlier events", () => {
    const closed = tuan({
      id: "closed",
      terms: { principal: 100_000, rateBp: 0, startDate: "2025-01-01" },
      events: [{ kind: "payment", onDate: "2025-02-01", amount: 100_000, interestPart: 0, principalPart: 100_000 }],
    });
    const partlyPaid = tuan({
      events: [{ kind: "payment", onDate: "2026-02-01", amount: 500_000, interestPart: 40_000, principalPart: 460_000 }],
    });
    const plan = planCommit(
      { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 1_570_800, date: "2026-03-01", note: "", cash: true },
      [closed, partlyPaid],
      cats,
    );
    // 1.540.000 × 2% = 30.800 interest, the rest closes the principal
    expect(plan.inserts.debtEvents).toEqual([
      expect.objectContaining({ debt_id: "debt-tuan", interest_part: 30_800, principal_part: 1_540_000 }),
    ]);
  });

  it("no open debt with that person → EntryError NO_DEBT", () => {
    expect(() =>
      planCommit(
        { type: "debt_payment", direction: "lent", person: "Lan", amount: 100_000, date: "2026-02-01", note: "", cash: true },
        [tuan()],
        cats,
      ),
    ).toThrow(expect.objectContaining({ code: "NO_DEBT" }));
    expect(new EntryError("NO_DEBT", "x")).toBeInstanceOf(Error);
  });

  it("payment dated before the debt's last event → BACKDATED", () => {
    const paid = tuan({ events: [{ kind: "payment", onDate: "2026-02-01", amount: 100_000, interestPart: 40_000, principalPart: 60_000 }] });
    expect(() =>
      planCommit(
        { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 100_000, date: "2026-01-20", note: "", cash: true },
        [paid],
        cats,
      ),
    ).toThrow(DebtError);
    expect(() =>
      planCommit(
        { type: "debt_payment", direction: "lent", person: "Tuấn", amount: 100_000, date: "2025-12-31", note: "", cash: true },
        [tuan()],
        cats,
      ),
    ).toThrow(expect.objectContaining({ code: "BACKDATED" }));
  });
});

describe("card purchases and payments", () => {
  const cards = [{ id: "card-sp", name: "SPaylater" }];
  const purchase = (over: object = {}) => ({
    type: "transaction" as const,
    kind: "expense" as const,
    categoryId: "cat-mua-sam",
    amount: 950_940,
    date: "2026-12-17",
    note: "Giày",
    source: "manual" as const,
    cardId: "card-sp",
    ...over,
  });
  const spDebt = (id: string, principal: number, startDate: string): OpenDebt => ({
    id,
    person: "SPaylater",
    direction: "borrowed",
    terms: { principal, rateBp: 0, startDate },
    events: [],
  });

  it("a purchase on a card → the expense plus a borrowed debt pointing at it", () => {
    const plan = planCommit(purchase(), [], cats, cards);
    expect(plan.inserts.transactions).toHaveLength(1);
    expect(plan.inserts.transactions![0]).toMatchObject({ kind: "expense", amount: 950_940, occurred_on: "2026-12-17" });
    expect(plan.inserts.debts).toEqual([
      {
        direction: "borrowed",
        person: "SPaylater",
        principal: 950_940,
        rate_bp: 0,
        start_date: "2026-12-17",
        note: "Giày",
        card_id: "card-sp",
        purchase_ref: 0,
      },
    ]);
  });

  it("income ignores the card", () => {
    const plan = planCommit(purchase({ kind: "income", categoryId: "cat-luong" }), [], cats, cards);
    expect(plan.inserts.debts).toBeUndefined();
  });

  it("an unknown card → EntryError", () => {
    expect(() => planCommit(purchase({ cardId: "nope" }), [], cats, cards)).toThrow(EntryError);
  });

  it("a card payment spreads over the card's debts, oldest first", () => {
    const plan = planCardPayment(
      { name: "SPaylater" },
      [spDebt("new", 503_025, "2026-12-10"), spDebt("old", 950_940, "2026-12-01")],
      1_000_000,
      "2026-12-17",
      "",
      cats,
    );
    expect(plan.inserts.debtEvents!.map((e) => [e.debt_id, e.amount, e.principal_part])).toEqual([
      ["old", 950_940, 950_940],
      ["new", 49_060, 49_060],
    ]);
  });

  it("paying more than the card owes → OVERPAY with the card's total", () => {
    try {
      planCardPayment({ name: "SPaylater" }, [spDebt("a", 950_940, "2026-12-01"), spDebt("b", 503_025, "2026-12-02")], 2_000_000, "2026-12-17", "", cats);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DebtError);
      expect((e as DebtError).code).toBe("OVERPAY");
      expect((e as DebtError).owed).toBe(1_453_965);
      expect((e as DebtError).message).toContain("SPaylater chỉ còn nợ");
    }
  });

  it("a typed payment in lower case with extra spaces finds the card's debts", () => {
    const plan = planCommit(
      { type: "debt_payment", direction: "borrowed", person: "  spaylater ", amount: 500_000, date: "2026-12-17", note: "", cash: true },
      [spDebt("a", 950_940, "2026-12-01")],
      cats,
    );
    expect(plan.inserts.debtEvents!.map((e) => e.debt_id)).toEqual(["a"]);
  });
});

describe("normalizePerson", () => {
  it("ignores case, diacritics, đ and extra spaces", () => {
    expect(normalizePerson("  Tuấn ")).toBe("tuan");
    expect(normalizePerson("ĐỨC  Anh")).toBe("duc anh");
    expect(normalizePerson("đức anh")).toBe(normalizePerson("Duc Anh"));
  });
});

describe("assertNotAfterToday", () => {
  it("allows today and earlier", () => {
    expect(() => assertNotAfterToday("2026-12-16", "2026-12-16")).not.toThrow();
    expect(() => assertNotAfterToday("2026-01-01", "2026-12-16")).not.toThrow();
  });
  it("refuses a date after today with a Vietnamese message", () => {
    let caught: unknown;
    try {
      assertNotAfterToday("2026-12-17", "2026-12-16");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EntryError);
    expect((caught as EntryError).code).toBe("FUTURE_DATE");
    expect((caught as EntryError).message).toBe(FUTURE_DATE_MESSAGE);
    expect(FUTURE_DATE_MESSAGE).toBe("Ngày này chưa tới, bạn chọn hôm nay hoặc trước đó nhé");
  });
});

describe("cash flag (Tiền đi qua tài khoản)", () => {
  it("debt_open carries the flag", () => {
    const plan = planCommit({ type: "debt_open", direction: "lent", person: "Tuấn", principal: 100_000, ratePercent: 0, date: "2026-12-18", note: "", cash: true }, [], cats);
    expect(plan.inserts.debts![0].cash).toBe(true);
  });

  it("a cash payment → events with cash, interest row on the balance", () => {
    const plan = planCommit({ type: "debt_payment", direction: "lent", person: "Tuấn", amount: 500_000, date: "2026-02-01", note: "", cash: true }, [tuan()], cats);
    expect(plan.inserts.debtEvents![0]).toMatchObject({ cash: true, interest_transaction: { off_balance: false } });
  });

  it("a payment in kind → no cash, interest row kept off the balance", () => {
    const plan = planCommit({ type: "debt_payment", direction: "lent", person: "Tuấn", amount: 500_000, date: "2026-02-01", note: "", cash: false }, [tuan()], cats);
    expect(plan.inserts.debtEvents![0]).toMatchObject({ cash: false, interest_transaction: { off_balance: true } });
  });

  it("a card debt never takes the flag (card payments already reach the balance)", () => {
    const card = tuan({ person: "Thẻ", direction: "borrowed", cardId: "card-1" });
    const plan = planCommit({ type: "debt_payment", direction: "borrowed", person: "Thẻ", amount: 500_000, date: "2026-02-01", note: "", cash: true }, [card], cats);
    expect(plan.inserts.debtEvents![0]).toMatchObject({ cash: false, interest_transaction: { off_balance: false } });
  });

  it("a card debt with no purchase of its own (by hand, attached) is paid out of Tài khoản", () => {
    const card = tuan({ person: "Thẻ", direction: "borrowed", cardId: "card-1", purchaseTransactionId: null });
    const plan = planCommit({ type: "debt_payment", direction: "borrowed", person: "Thẻ", amount: 500_000, date: "2026-02-01", note: "", cash: false }, [card], cats);
    expect(plan.inserts.debtEvents![0]).toMatchObject({ cash: true, interest_transaction: { off_balance: false } });
  });

  it("a waiver never moves cash", () => {
    const plan = planWaiver(tuan(), "2026-02-01", { interest: 40_000, principal: 0 }, "");
    expect(plan.inserts.debtEvents![0].cash).toBe(false);
  });
});
