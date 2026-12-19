import { describe, expect, it } from "vitest";
import {
  accountBalance,
  accruedInterest,
  rateText,
  checkSavingsMoves,
  isDong,
  isMoveAmount,
  maxWithdrawable,
  monthlySavings,
  moveProblem,
  overdrawMessage,
  savingsBalance,
  savingsCheckMessage,
  savingsTotal,
  savingsYear,
  shortDong,
  fullDong,
  viDate,
  type Flow,
  type SavingsMove,
  type Wallet,
} from "./wallets";
import { goalProgress } from "./wallets";

const savings = (over: Partial<Wallet> = {}): Wallet => ({ id: "s1", kind: "savings", name: "Tiết kiệm", openingBalance: 30_000_000, openedOn: "2026-12-01", ...over });
const account = (over: Partial<Wallet> = {}): Wallet => ({ id: "a1", kind: "account", name: "Tài khoản", openingBalance: 12_400_000, openedOn: "2026-12-01", ...over });
let n = 0;
const move = (direction: SavingsMove["direction"], amount: number, occurredOn: string, walletId = "s1"): SavingsMove => ({ id: `m${++n}`, walletId, direction, amount, occurredOn });
const dep = (amount: number, on: string, walletId?: string) => move("deposit", amount, on, walletId);
const wd = (amount: number, on: string, walletId?: string) => move("withdraw", amount, on, walletId);
const income = (amount: number, occurredOn: string): Flow => ({ kind: "income", amount, occurredOn });
const expense = (amount: number, occurredOn: string): Flow => ({ kind: "expense", amount, occurredOn });

describe("savingsBalance", () => {
  it("is the opening balance with no moves", () => {
    expect(savingsBalance(savings(), [])).toBe(30_000_000);
  });

  it("adds deposits and subtracts withdrawals", () => {
    expect(savingsBalance(savings(), [dep(5_000_000, "2026-12-05"), wd(3_000_000, "2026-12-10")])).toBe(32_000_000);
  });

  it("counts a move on the opening day and ignores one dated before it", () => {
    const moves = [dep(1_000, "2026-12-01"), dep(999_999, "2026-11-30"), wd(500_000, "2026-11-01")];
    expect(savingsBalance(savings(), moves)).toBe(30_001_000);
  });

  it("only counts the wallet's own moves", () => {
    expect(savingsBalance(savings(), [dep(7, "2026-12-02", "other"), dep(5, "2026-12-02")])).toBe(30_000_005);
  });

  it("a card purchase does not touch the account until the card is paid (choice B)", () => {
    const shoes = { ...expense(950_940, "2026-12-17"), viaCard: true };
    expect(accountBalance(account({ openingBalance: 10_000_000 }), [shoes], [])).toBe(10_000_000);
    expect(accountBalance(account({ openingBalance: 10_000_000 }), [shoes], [], undefined, [{ principal: 950_940, occurredOn: "2026-12-20" }])).toBe(9_049_060);
  });

  it("counts a card payment's interest once (as its expense) and its principal once", () => {
    const interest = expense(20_000, "2026-12-20");
    expect(accountBalance(account({ openingBalance: 1_000_000 }), [interest], [], undefined, [{ principal: 500_000, occurredOn: "2026-12-20" }])).toBe(480_000);
  });

  it("ignores card payments before the account opened or after the as-of day", () => {
    const pays = [
      { principal: 1_000, occurredOn: "2026-11-30" },
      { principal: 2_000, occurredOn: "2026-12-25" },
    ];
    expect(accountBalance(account({ openingBalance: 0 }), [], [], "2026-12-20", pays)).toBe(0);
  });

  it("can be read as of a day", () => {
    const moves = [dep(5_000_000, "2026-12-05"), wd(3_000_000, "2026-12-10")];
    expect(savingsBalance(savings(), moves, "2026-12-04")).toBe(30_000_000);
    expect(savingsBalance(savings(), moves, "2026-12-05")).toBe(35_000_000);
    expect(savingsBalance(savings(), moves, "2026-12-10")).toBe(32_000_000);
  });

  it("works across the year boundary", () => {
    const moves = [wd(10_000_000, "2026-12-31"), dep(2_000_000, "2027-01-01")];
    expect(savingsBalance(savings(), moves, "2026-12-31")).toBe(20_000_000);
    expect(savingsBalance(savings(), moves)).toBe(22_000_000);
  });

  it("refuses the account wallet and fractional đồng", () => {
    expect(() => savingsBalance(account(), [])).toThrow(TypeError);
    expect(() => savingsBalance(savings(), [dep(1.5, "2026-12-02")])).toThrow(RangeError);
    expect(() => savingsBalance(savings({ openingBalance: 0.5 }), [])).toThrow(RangeError);
  });
});

describe("accountBalance", () => {
  it("is the opening balance with nothing else", () => {
    expect(accountBalance(account(), [], [])).toBe(12_400_000);
  });

  it("adds income, subtracts expense, ignoring transactions before the opening day", () => {
    const txns = [income(10_000_000, "2026-12-05"), expense(2_000_000, "2026-12-06"), expense(9_000_000, "2026-11-30"), income(1, "2026-12-01")];
    expect(accountBalance(account(), txns, [])).toBe(12_400_000 + 10_000_000 - 2_000_000 + 1);
  });

  it("a deposit leaves the account and a withdrawal comes back", () => {
    const moves = [dep(5_000_000, "2026-12-05"), wd(3_000_000, "2026-12-10")];
    expect(accountBalance(account(), [], moves)).toBe(12_400_000 - 5_000_000 + 3_000_000);
  });

  it("sums the moves of every savings wallet and ignores moves before the account opened", () => {
    const moves = [dep(1_000, "2026-12-02", "s1"), dep(2_000, "2026-12-03", "s2"), dep(50_000, "2026-11-29", "s1")];
    expect(accountBalance(account(), [], moves)).toBe(12_400_000 - 3_000);
  });

  it("may go negative", () => {
    expect(accountBalance(account({ openingBalance: 1_000_000 }), [expense(500_000, "2026-12-02")], [dep(2_000_000, "2026-12-03")])).toBe(-1_500_000);
    expect(accountBalance(account({ openingBalance: -300_000 }), [], [])).toBe(-300_000);
  });

  it("leaves loans out: only income and expense rows are passed in", () => {
    // a loan is not a transaction row, so a 2tr loan changes nothing here
    expect(accountBalance(account(), [expense(35_000, "2026-12-16")], [])).toBe(12_365_000);
  });

  it("can be read as of a day", () => {
    const txns = [income(100, "2026-12-05"), expense(40, "2026-12-20")];
    expect(accountBalance(account({ openingBalance: 0 }), txns, [], "2026-12-10")).toBe(100);
  });

  it("refuses a savings wallet and fractional đồng", () => {
    expect(() => accountBalance(savings(), [], [])).toThrow(TypeError);
    expect(() => accountBalance(account(), [expense(0.5, "2026-12-02")], [])).toThrow(RangeError);
  });

  it("a withdrawal followed by the account balance equals the savings drop (money is conserved)", () => {
    const w = savings();
    const a = account();
    const moves = [dep(4_000_000, "2026-12-03"), wd(1_500_000, "2026-12-09")];
    expect(savingsBalance(w, moves) + accountBalance(a, [], moves)).toBe(w.openingBalance + a.openingBalance);
  });
});

describe("savingsTotal with several savings wallets", () => {
  it("adds every savings wallet and skips the account", () => {
    const wallets = [account(), savings(), savings({ id: "s2", openingBalance: 5_000_000 })];
    const moves = [dep(1_000_000, "2026-12-02", "s1"), wd(2_000_000, "2026-12-03", "s2")];
    expect(savingsTotal(wallets, moves)).toBe(31_000_000 + 3_000_000);
  });
});

describe("monthlySavings", () => {
  const moves = [
    dep(5_000_000, "2026-11-05"),
    wd(2_000_000, "2026-11-20"),
    dep(1_000_000, "2026-12-01"),
    wd(4_000_000, "2026-12-31"),
    dep(8_000_000, "2027-01-01"),
    dep(1_000, "2026-12-15", "s2"),
  ];

  it("splits deposited, withdrawn and net per month, oldest first", () => {
    expect(monthlySavings(moves, ["s1"])).toEqual([
      { month: "2026-11", deposited: 5_000_000, withdrawn: 2_000_000, net: 3_000_000 },
      { month: "2026-12", deposited: 1_000_000, withdrawn: 4_000_000, net: -3_000_000 },
      { month: "2027-01", deposited: 8_000_000, withdrawn: 0, net: 8_000_000 },
    ]);
  });

  it("puts 31 Dec and 1 Jan in different months and years", () => {
    const year26 = savingsYear(moves, 2026, ["s1"]);
    const year27 = savingsYear(moves, 2027, ["s1"]);
    expect(year26.months[11]).toMatchObject({ month: "2026-12", withdrawn: 4_000_000 });
    expect(year26.totals).toEqual({ deposited: 6_000_000, withdrawn: 6_000_000, net: 0 });
    expect(year27.months[0]).toMatchObject({ month: "2027-01", deposited: 8_000_000, hasData: true });
    expect(year27.totals.net).toBe(8_000_000);
  });

  it("covers every wallet when no ids are given, or just the chosen ones", () => {
    expect(monthlySavings(moves).find((m) => m.month === "2026-12")?.deposited).toBe(1_001_000);
    expect(monthlySavings(moves, ["s2"])).toEqual([{ month: "2026-12", deposited: 1_000, withdrawn: 0, net: 1_000 }]);
    expect(monthlySavings(moves, [])).toEqual([]);
  });

  it("gives 12 months for a year with no moves", () => {
    const { months, totals } = savingsYear(moves, 2030);
    expect(months).toHaveLength(12);
    expect(months.every((m) => !m.hasData && m.net === 0)).toBe(true);
    expect(totals).toEqual({ deposited: 0, withdrawn: 0, net: 0 });
  });

  it("refuses fractional đồng", () => {
    expect(() => monthlySavings([dep(0.5, "2026-12-01")])).toThrow(RangeError);
  });
});

describe("checkSavingsMoves", () => {
  it("accepts a withdrawal of exactly the balance", () => {
    expect(checkSavingsMoves(savings(), [wd(30_000_000, "2026-12-02")])).toEqual({ ok: true });
  });

  it("refuses a withdrawal above the balance, naming the day", () => {
    expect(checkSavingsMoves(savings(), [wd(30_000_001, "2026-12-02")])).toEqual({ ok: false, code: "OVERDRAW", date: "2026-12-02", balance: -1 });
  });

  it("refuses a move dated before the wallet opened", () => {
    expect(checkSavingsMoves(savings(), [dep(1, "2026-11-30")])).toEqual({ ok: false, code: "BEFORE_OPENED", date: "2026-11-30" });
  });

  it("checks the running balance in date order, whatever order the moves come in", () => {
    const moves = [wd(35_000_000, "2026-12-10"), dep(5_000_000, "2026-12-05")];
    expect(checkSavingsMoves(savings(), moves)).toEqual({ ok: true });
    expect(checkSavingsMoves(savings(), [wd(35_000_000, "2026-12-10"), dep(5_000_000, "2026-12-11")])).toMatchObject({ ok: false, date: "2026-12-10" });
  });

  it("counts a day's deposits before its withdrawals", () => {
    expect(checkSavingsMoves(savings({ openingBalance: 0 }), [wd(700, "2026-12-12"), dep(700, "2026-12-12")])).toEqual({ ok: true });
  });

  it("catches a later dip when an earlier deposit is removed", () => {
    const withDeposit = [dep(5_000_000, "2026-12-05"), wd(34_000_000, "2026-12-20")];
    expect(checkSavingsMoves(savings(), withDeposit)).toEqual({ ok: true });
    expect(checkSavingsMoves(savings(), withDeposit.slice(1))).toMatchObject({ ok: false, code: "OVERDRAW", date: "2026-12-20" });
  });

  it("works across the year boundary", () => {
    const moves = [wd(30_000_000, "2026-12-31"), dep(1, "2027-01-01"), wd(1, "2027-01-01")];
    expect(checkSavingsMoves(savings(), moves)).toEqual({ ok: true });
    expect(checkSavingsMoves(savings(), [...moves, wd(1, "2027-01-02")])).toMatchObject({ ok: false, date: "2027-01-02" });
  });

  it("ignores other wallets' moves", () => {
    expect(checkSavingsMoves(savings(), [wd(99_000_000, "2026-12-02", "other")])).toEqual({ ok: true });
  });
});

describe("maxWithdrawable", () => {
  const w = savings({ openingBalance: 10_000_000 });

  it("is the balance on that day", () => {
    expect(maxWithdrawable(w, [dep(5_000_000, "2026-12-05")], "2026-12-06")).toBe(15_000_000);
    expect(maxWithdrawable(w, [dep(5_000_000, "2026-12-05")], "2026-12-04")).toBe(10_000_000);
  });

  it("is held down by a later withdrawal", () => {
    expect(maxWithdrawable(w, [wd(8_000_000, "2026-12-20")], "2026-12-05")).toBe(2_000_000);
  });

  it("counts a deposit on the same day, ignores moves before the opening day, and never goes below 0", () => {
    expect(maxWithdrawable(w, [dep(1_000, "2026-12-05"), dep(9, "2026-11-01")], "2026-12-05")).toBe(10_001_000);
    expect(maxWithdrawable(savings({ openingBalance: 0 }), [], "2026-12-05")).toBe(0);
    expect(maxWithdrawable(savings({ openingBalance: 0 }), [wd(5, "2026-12-09")], "2026-12-05")).toBe(0);
  });
});

describe("amounts and messages", () => {
  it("accepts only whole đồng from 1 to 10^12", () => {
    expect(isMoveAmount(1)).toBe(true);
    expect(isMoveAmount(1_000_000_000_000)).toBe(true);
    for (const bad of [0, -5, 1.5, NaN, Infinity, 1_000_000_000_001, "5", null]) expect(isMoveAmount(bad)).toBe(false);
    expect(isDong(-5)).toBe(true);
    expect(isDong(0.1)).toBe(false);
  });

  it("writes dates and errors in Vietnamese", () => {
    expect(viDate("2026-12-05")).toBe("05/12/2026");
    expect(overdrawMessage(5_000_000, "2026-12-05")).toBe("Chỉ rút được tối đa 5.000.000đ từ ví này vào ngày 05/12/2026");
    expect(overdrawMessage(0, "2026-12-05")).toBe("Ví này chưa có tiền để rút vào ngày 05/12/2026");
    expect(savingsCheckMessage({ ok: false, code: "OVERDRAW", date: "2026-12-20", balance: -1_000 }, "2026-12-01")).toBe(
      "Không làm được vì ngày 20/12/2026 ví tiết kiệm sẽ âm 1.000đ",
    );
    expect(savingsCheckMessage({ ok: false, code: "BEFORE_OPENED", date: "2026-11-30" }, "2026-12-01")).toBe("Ngày phải từ 01/12/2026, lúc ví này bắt đầu");
  });
});

describe("moveProblem", () => {
  const w = savings({ openingBalance: 10_000_000 });
  const today = "2026-12-17";
  const m = (direction: SavingsMove["direction"], amount: number, occurredOn: string) => ({ direction, amount, occurredOn });

  it("accepts a deposit and a withdrawal within the balance", () => {
    expect(moveProblem(w, [], m("deposit", 1, today), today)).toBeNull();
    expect(moveProblem(w, [], m("withdraw", 10_000_000, today), today)).toBeNull();
  });

  it("refuses a withdrawal above the balance with the maximum in the message", () => {
    expect(moveProblem(w, [], m("withdraw", 10_000_001, "2026-12-10"), today)).toBe("Chỉ rút được tối đa 10.000.000đ từ ví này vào ngày 10/12/2026");
  });

  it("refuses a date before the wallet opened and a date in the future", () => {
    expect(moveProblem(w, [], m("deposit", 5, "2026-11-30"), today)).toBe("Ngày phải từ 01/12/2026, lúc ví này bắt đầu");
    expect(moveProblem(w, [], m("deposit", 5, "2026-12-18"), today)).toBe("Ngày chưa tới");
  });

  it("refuses amounts that are not whole đồng above 0", () => {
    for (const amount of [0, -1, 2.5, NaN]) expect(moveProblem(w, [], m("deposit", amount, today), today)).not.toBeNull();
  });

  it("refuses a withdrawal that a later withdrawal could no longer cover", () => {
    const later = [wd(9_000_000, "2026-12-15")];
    expect(moveProblem(w, later, m("withdraw", 1_000_001, "2026-12-10"), today)).toContain("tối đa 1.000.000đ");
    expect(moveProblem(w, later, m("withdraw", 1_000_000, "2026-12-10"), today)).toBeNull();
  });
});

describe("shortDong", () => {
  it("writes compact figures with a true minus", () => {
    expect(shortDong(12_400_000)).toBe("12,4tr");
    expect(shortDong(0)).toBe("0đ");
    expect(shortDong(-1_500_000)).toBe("−1,5tr");
    expect(shortDong(-500)).toBe("−500đ");
  });
});

describe("fullDong", () => {
  it("writes every digit with dots and a true minus", () => {
    expect(fullDong(12_400_000)).toBe("12.400.000đ");
    expect(fullDong(0)).toBe("0đ");
    expect(fullDong(-1_500_000)).toBe("−1.500.000đ");
  });
});

describe("accountBalance with Sổ nợ cash flows", () => {
  const acc = account({ openingBalance: 1_000_000 });
  it("lending through the account takes it out, a cash repayment brings it back", () => {
    expect(accountBalance(acc, [], [], undefined, [], [{ amount: -100_000, occurredOn: "2026-12-10" }])).toBe(900_000);
    expect(
      accountBalance(acc, [], [], undefined, [], [
        { amount: -100_000, occurredOn: "2026-12-10" },
        { amount: 40_000, occurredOn: "2026-12-12" },
      ]),
    ).toBe(940_000);
  });
  it("skips flows before the account opened or after asOf", () => {
    expect(accountBalance(acc, [], [], "2026-12-11", [], [{ amount: -5, occurredOn: "2026-11-30" }, { amount: -7, occurredOn: "2026-12-12" }])).toBe(1_000_000);
  });
  it("an interest row kept off the balance does not count", () => {
    expect(accountBalance(acc, [{ kind: "income", amount: 30_000, occurredOn: "2026-12-12", offBalance: true }], [])).toBe(1_000_000);
  });
});

describe("goalProgress", () => {
  it("left to save and, with a deadline, how much a month (rounded up to a nghìn)", () => {
    // Dec 2026 → Jun 2027: 7 months to save in (this one included); 20tr left → 2.857.143 → 2.858.000
    expect(goalProgress(10_000_000, 30_000_000, "2027-06-30", "2026-12-19")).toEqual({ percent: 33, left: 20_000_000, perMonth: 2_858_000, late: false });
  });
  it("no deadline: no monthly figure", () => {
    expect(goalProgress(10_000_000, 30_000_000, null, "2026-12-19")).toEqual({ percent: 33, left: 20_000_000, perMonth: null, late: false });
  });
  it("reached", () => {
    expect(goalProgress(31_000_000, 30_000_000, "2027-06-30", "2026-12-19")).toEqual({ percent: 100, left: 0, perMonth: null, late: false });
  });
  it("deadline this month counts as one month; past it is late", () => {
    expect(goalProgress(0, 1_000_000, "2026-12-31", "2026-12-19").perMonth).toBe(1_000_000);
    expect(goalProgress(0, 1_000_000, "2026-12-01", "2026-12-19")).toMatchObject({ perMonth: null, late: true });
  });
});

describe("interest", () => {
  it("adds to savings only: not to the account, not to Gửi/Rút per month", () => {
    const moves = [dep(5_000_000, "2026-12-05"), move("interest", 2_846, "2026-12-06"), move("adjust", 1_000, "2026-12-07")];
    expect(savingsBalance(savings(), moves)).toBe(35_001_846);
    expect(accountBalance(account(), [], moves)).toBe(7_400_000);
    expect(monthlySavings(moves)).toEqual([{ month: "2026-12", deposited: 5_000_000, withdrawn: 0, net: 5_000_000 }]);
  });

  it("an adjustment may not take the wallet below zero", () => {
    expect(checkSavingsMoves(savings({ openingBalance: 100 }), [move("adjust", 101, "2026-12-02")]).ok).toBe(false);
  });

  it("accrues daily-compounded interest at the yearly rate", () => {
    // MoMo-like: 25tr at ~4,15%/năm earns about 2.846đ a day
    expect(accruedInterest(25_000_000, 415, "2026-12-18", "2026-12-19")).toBe(2_842);
    expect(accruedInterest(25_000_000, 400, "2026-12-01", "2026-12-31")).toBe(82_323);
    expect(accruedInterest(25_000_000, 400, "2026-12-19", "2026-12-19")).toBe(0);
    expect(accruedInterest(0, 400, "2026-12-01", "2026-12-31")).toBe(0);
    expect(rateText(350)).toBe("3,5%/năm");
  });
});
