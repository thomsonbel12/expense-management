import { formatVnd, formatVndShort } from "./money";

/**
 * Wallets: one account balance and any number of savings wallets. Balances are never stored; they
 * are computed here from the opening balance, the savings moves and (for the account) the income and
 * expense transactions. Everything is integer đồng. Loans and debts (Sổ nợ) are not part of the
 * account balance.
 */

export const MAX_DONG = 1_000_000_000_000;

export type WalletKind = "account" | "savings";
/** interest: + savings, adjust: − savings; neither touches the account and neither is income. */
export type MoveDirection = "deposit" | "withdraw" | "interest" | "adjust";

export type Wallet = {
  id: string;
  kind: WalletKind;
  name: string;
  /** whole đồng; a savings wallet never opens below 0, the account may */
  openingBalance: number;
  /** YYYY-MM-DD: nothing dated before it counts */
  openedOn: string;
  /** savings only: what it is saving towards, and by when (both optional) */
  goalAmount?: number | null;
  goalDate?: string | null;
  /** savings only: annual interest in basis points (400 = 4%/năm), counted up to accruedOn */
  rateBp?: number | null;
  accruedOn?: string | null;
};

/** deposit = account → savings, withdraw = savings → account */
export type SavingsMove = {
  id: string;
  walletId: string;
  direction: MoveDirection;
  amount: number;
  occurredOn: string;
  note?: string;
  /** the running auto-accrued interest row of its month */
  auto?: boolean;
};

/** The part of a transaction that moves the account balance (loans are not transactions). */
/** viaCard: an expense paid with a card; it reaches the account only when the card is paid (choice B). */
/** offBalance: the interest of a debt payment that did not go through the account. */
export type Flow = { kind: "income" | "expense"; amount: number; occurredOn: string; viaCard?: boolean; offBalance?: boolean };

/** The principal part of a payment on a card purchase: the day the account pays for it. */
export type CardPaymentFlow = { principal: number; occurredOn: string };

/** The principal of a Sổ nợ entry flagged "Tiền đi qua tài khoản": + into the account, − out of it. */
export type DebtCashFlow = { amount: number; occurredOn: string };

/** A whole number of đồng that JavaScript can add exactly. */
export function isDong(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n);
}

/** What a deposit or withdrawal may be: whole đồng, above 0, at most 10^12. */
export function isMoveAmount(n: unknown): n is number {
  return isDong(n) && n > 0 && n <= MAX_DONG;
}

function dong(n: number, what: string): number {
  if (!isDong(n)) throw new RangeError(`${what} must be a whole number of đồng`);
  return n;
}

const adds = (m: SavingsMove) => m.direction === "deposit" || m.direction === "interest";
const signed = (m: SavingsMove) => (adds(m) ? dong(m.amount, "amount") : -dong(m.amount, "amount"));
/** A move between the account and savings (interest and adjustments stay inside the wallet). */
const isTransfer = (m: SavingsMove) => m.direction === "deposit" || m.direction === "withdraw";

/** Moves of one wallet on or after the day it opened (and on or before `asOf` when given). */
function counted(wallet: Wallet, moves: SavingsMove[], asOf?: string): SavingsMove[] {
  return moves.filter((m) => m.walletId === wallet.id && m.occurredOn >= wallet.openedOn && (asOf === undefined || m.occurredOn <= asOf));
}

/** opening + deposits − withdrawals, ignoring moves dated before the wallet opened. */
export function savingsBalance(wallet: Wallet, moves: SavingsMove[], asOf?: string): number {
  if (wallet.kind !== "savings") throw new TypeError("savingsBalance needs a savings wallet");
  return dong(wallet.openingBalance, "opening balance") + counted(wallet, moves, asOf).reduce((s, m) => s + signed(m), 0);
}

/**
 * opening + income − expense (transactions on or after the day the account opened)
 * − deposits + withdrawals (savings moves of every wallet, same rule)
 * − principal paid on card purchases (same rule); card-paid expenses themselves are skipped
 * ± principal of Sổ nợ entries flagged cash (same rule); interest rows flagged offBalance are skipped.
 * May be negative.
 */
export function accountBalance(
  wallet: Wallet,
  txns: Flow[],
  moves: SavingsMove[],
  asOf?: string,
  cardPayments: CardPaymentFlow[] = [],
  debtCash: DebtCashFlow[] = [],
): number {
  if (wallet.kind !== "account") throw new TypeError("accountBalance needs the account wallet");
  let sum = dong(wallet.openingBalance, "opening balance");
  for (const t of txns) {
    if (t.viaCard || t.offBalance || t.occurredOn < wallet.openedOn || (asOf !== undefined && t.occurredOn > asOf)) continue;
    sum += t.kind === "income" ? dong(t.amount, "amount") : -dong(t.amount, "amount");
  }
  for (const m of moves) {
    if (!isTransfer(m) || m.occurredOn < wallet.openedOn || (asOf !== undefined && m.occurredOn > asOf)) continue;
    sum -= signed(m); // a deposit leaves the account, a withdrawal comes back
  }
  for (const p of cardPayments) {
    if (p.occurredOn < wallet.openedOn || (asOf !== undefined && p.occurredOn > asOf)) continue;
    sum -= dong(p.principal, "card payment");
  }
  for (const f of debtCash) {
    if (f.occurredOn < wallet.openedOn || (asOf !== undefined && f.occurredOn > asOf)) continue;
    sum += dong(f.amount, "debt cash");
  }
  return sum;
}

/** Total of every savings wallet's balance. */
export function savingsTotal(wallets: Wallet[], moves: SavingsMove[], asOf?: string): number {
  return wallets.filter((w) => w.kind === "savings").reduce((s, w) => s + savingsBalance(w, moves, asOf), 0);
}

// ---------------------------------------------------------------- per month

export type SavingsMonth = { month: string; deposited: number; withdrawn: number; net: number };
export type SavingsYearMonth = SavingsMonth & { hasData: boolean };

function pick(moves: SavingsMove[], walletIds?: string[]): SavingsMove[] {
  if (!walletIds) return moves;
  const ids = new Set(walletIds);
  return moves.filter((m) => ids.has(m.walletId));
}

/** Deposited, withdrawn and net (deposited − withdrawn) per month, oldest first, only months that have a move. */
export function monthlySavings(moves: SavingsMove[], walletIds?: string[]): SavingsMonth[] {
  const byMonth = new Map<string, SavingsMonth>();
  for (const m of pick(moves, walletIds).filter(isTransfer)) {
    const month = m.occurredOn.slice(0, 7);
    const row = byMonth.get(month) ?? { month, deposited: 0, withdrawn: 0, net: 0 };
    if (m.direction === "deposit") row.deposited += dong(m.amount, "amount");
    else if (m.direction === "withdraw") row.withdrawn += dong(m.amount, "amount");
    row.net = row.deposited - row.withdrawn;
    byMonth.set(month, row);
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** The 12 months of `year` (empty months are zeros with hasData false) and the year totals. */
export function savingsYear(
  moves: SavingsMove[],
  year: number,
  walletIds?: string[],
): { months: SavingsYearMonth[]; totals: { deposited: number; withdrawn: number; net: number } } {
  const rows = new Map(monthlySavings(moves, walletIds).map((r) => [r.month, r]));
  const months = Array.from({ length: 12 }, (_, i): SavingsYearMonth => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const r = rows.get(month);
    return r ? { ...r, hasData: true } : { month, deposited: 0, withdrawn: 0, net: 0, hasData: false };
  });
  const deposited = months.reduce((s, m) => s + m.deposited, 0);
  const withdrawn = months.reduce((s, m) => s + m.withdrawn, 0);
  return { months, totals: { deposited, withdrawn, net: deposited - withdrawn } };
}

// ---------------------------------------------------------------- the savings rule

export type SavingsCheck =
  | { ok: true }
  | { ok: false; code: "BEFORE_OPENED"; date: string }
  | { ok: false; code: "OVERDRAW"; date: string; balance: number };

/**
 * The rule the database enforces too: no move before the wallet opened, and the balance at the end
 * of every day stays at or above 0 (a day's deposits count before its withdrawals). `moves` is the
 * wallet's complete list as it would be after the change.
 */
export function checkSavingsMoves(wallet: Wallet, moves: SavingsMove[]): SavingsCheck {
  const own = moves.filter((m) => m.walletId === wallet.id);
  const early = own.map((m) => m.occurredOn).filter((d) => d < wallet.openedOn).sort()[0];
  if (early !== undefined) return { ok: false, code: "BEFORE_OPENED", date: early };
  const net = new Map<string, number>();
  for (const m of own) net.set(m.occurredOn, (net.get(m.occurredOn) ?? 0) + signed(m));
  let balance = dong(wallet.openingBalance, "opening balance");
  for (const date of [...net.keys()].sort()) {
    balance += net.get(date)!;
    if (balance < 0) return { ok: false, code: "OVERDRAW", date, balance };
  }
  return { ok: true };
}

/**
 * The most that can be withdrawn on `date` without any day from then on dipping below 0.
 * `moves` is the wallet's list without the move being added or edited.
 */
export function maxWithdrawable(wallet: Wallet, moves: SavingsMove[], date: string): number {
  const own = counted(wallet, moves);
  const days = [...new Set([date, ...own.map((m) => m.occurredOn).filter((d) => d > date)])].sort();
  let lowest = Infinity;
  for (const day of days) {
    const balance = dong(wallet.openingBalance, "opening balance") + own.filter((m) => m.occurredOn <= day).reduce((s, m) => s + signed(m), 0);
    lowest = Math.min(lowest, balance);
  }
  return Math.max(0, lowest);
}

// ---------------------------------------------------------------- interest

/**
 * Interest earned on `balance` from `from` to `to` (YYYY-MM-DD) at `rateBp`/năm, compounded daily
 * like an e-wallet pocket, in whole đồng. 0 for no days or no money.
 */
export function accruedInterest(balance: number, rateBp: number, from: string, to: string): number {
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  if (days <= 0 || balance <= 0) return 0;
  return Math.round(balance * ((1 + rateBp / 10_000 / 365) ** days - 1));
}

/** "4%/năm" or "3,5%/năm" from basis points. */
export function rateText(rateBp: number): string {
  return `${String(rateBp / 100).replace(".", ",")}%/năm`;
}

/** 2026-12-05 → 05/12/2026 */
export function viDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

/** Vietnamese message for a withdrawal that is too large. */
export function overdrawMessage(max: number, date: string): string {
  return max === 0
    ? `Ví này chưa có tiền để rút vào ngày ${viDate(date)}`
    : `Chỉ rút được tối đa ${formatVnd(max)} từ ví này vào ngày ${viDate(date)}`;
}

/** Vietnamese message for a failed `checkSavingsMoves`. */
export function savingsCheckMessage(check: Exclude<SavingsCheck, { ok: true }>, openedOn: string): string {
  return check.code === "BEFORE_OPENED"
    ? `Ngày phải từ ${viDate(openedOn)}, lúc ví này bắt đầu`
    : `Không làm được vì ngày ${viDate(check.date)} ví tiết kiệm sẽ âm ${formatVnd(-check.balance)}`;
}

/**
 * Why a new or edited move is refused (Vietnamese message), or null when it is fine. `others` is the
 * wallet's moves without this one. Dates after `today` are refused; a withdrawal may not exceed what
 * the wallet holds on that day or on any later day that already has moves.
 */
export function moveProblem(wallet: Wallet, others: SavingsMove[], move: Omit<SavingsMove, "id" | "walletId">, today: string): string | null {
  if (!isMoveAmount(move.amount)) return "Nhập số tiền là số nguyên lớn hơn 0";
  if (move.occurredOn > today) return "Ngày chưa tới";
  if (move.occurredOn < wallet.openedOn) return `Ngày phải từ ${viDate(wallet.openedOn)}, lúc ví này bắt đầu`;
  if (move.direction === "withdraw") {
    const max = maxWithdrawable(wallet, others, move.occurredOn);
    if (move.amount > max) return overdrawMessage(max, move.occurredOn);
  }
  const check = checkSavingsMoves(wallet, [...others, { id: "new", walletId: wallet.id, ...move }]);
  return check.ok ? null : savingsCheckMessage(check, wallet.openedOn);
}

/** Compact figure for tight spots: `12,4tr`, with a true minus when negative (`−1,5tr`). */
export function shortDong(n: number): string {
  return n < 0 ? `−${formatVndShort(-n)}` : formatVndShort(n);
}

/** Every digit, dot-grouped, with a true minus when negative (`−1.500.000đ`). */
export function fullDong(n: number): string {
  return n < 0 ? `−${formatVnd(-n)}` : formatVnd(n);
}

/** Cookie set by the eye on the Ví row; the server reads it so a hidden balance never flashes on load. */
export const HIDE_BALANCE_COOKIE = "vi_hide_balance";

/**
 * A savings goal: how far along, what is left, and (with a deadline not yet passed) what to put away
 * each month, the current month included, rounded up to a nghìn.
 */
export function goalProgress(
  balance: number,
  goal: number,
  goalDate: string | null,
  today: string,
): { percent: number; left: number; perMonth: number | null; late: boolean } {
  const left = Math.max(goal - balance, 0);
  const percent = Math.min(Math.floor((Math.max(balance, 0) * 100) / goal), 100);
  const late = left > 0 && goalDate !== null && goalDate < today;
  if (left === 0 || goalDate === null || late) return { percent, left, perMonth: null, late };
  const months = (Number(goalDate.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(goalDate.slice(5, 7)) - Number(today.slice(5, 7)) + 1;
  return { percent, left, perMonth: Math.ceil(left / months / 1000) * 1000, late };
}
