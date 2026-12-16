import { formatVnd } from "@/lib/money";
import { accruedInterest } from "./interest";

export type DebtTerms = { principal: number; rateBp: number; startDate: string };
export type DebtEvent = {
  kind: "payment" | "adjustment";
  onDate: string;
  amount: number;
  interestPart: number;
  principalPart: number;
};
export type DebtState = { principal: number; unpaidInterest: number; lastDate: string };

export type DebtErrorCode = "OVERPAY" | "BACKDATED" | "NON_POSITIVE" | "OVER_WAIVE";

export class DebtError extends Error {
  code: DebtErrorCode;
  owed?: number;

  constructor(code: DebtErrorCode, message: string, owed?: number) {
    super(message);
    this.name = "DebtError";
    this.code = code;
    if (owed !== undefined) this.owed = owed;
  }
}

export function initialState(terms: DebtTerms): DebtState {
  return { principal: terms.principal, unpaidInterest: 0, lastDate: terms.startDate };
}

/** Interest owed on `onDate`: rounded accrual since the last event plus carried unpaid interest. */
export function interestDueAt(state: DebtState, rateBp: number, onDate: string): number {
  return Math.round(accruedInterest(state.principal, rateBp, state.lastDate, onDate)) + state.unpaidInterest;
}

function assertNotBackdated(state: DebtState, onDate: string): void {
  if (onDate < state.lastDate) {
    throw new DebtError("BACKDATED", `Ngày không được trước ${state.lastDate}`);
  }
}

/** Split a cash payment: interest first, the rest to principal. Refuses amounts above what is owed. */
export function splitPayment(
  state: DebtState,
  rateBp: number,
  onDate: string,
  amount: number,
): { interestPart: number; principalPart: number; next: DebtState } {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new DebtError("NON_POSITIVE", "Số tiền phải lớn hơn 0");
  }
  assertNotBackdated(state, onDate);
  const due = interestDueAt(state, rateBp, onDate);
  const owed = state.principal + due;
  if (amount > owed) {
    throw new DebtError("OVERPAY", `Số tiền vượt quá số còn nợ (${formatVnd(owed)})`, owed);
  }
  const interestPart = Math.min(amount, due);
  const principalPart = amount - interestPart;
  return {
    interestPart,
    principalPart,
    next: { principal: state.principal - principalPart, unpaidInterest: due - interestPart, lastDate: onDate },
  };
}

/** Forgive interest and/or principal without cash changing hands. */
export function applyWaiver(
  state: DebtState,
  rateBp: number,
  onDate: string,
  waive: { interest: number; principal: number },
): { interestPart: number; principalPart: number; next: DebtState } {
  const { interest, principal } = waive;
  if (!Number.isInteger(interest) || !Number.isInteger(principal) || interest < 0 || principal < 0 || interest + principal === 0) {
    throw new DebtError("NON_POSITIVE", "Số tiền miễn phải lớn hơn 0");
  }
  assertNotBackdated(state, onDate);
  const due = interestDueAt(state, rateBp, onDate);
  if (interest > due) {
    throw new DebtError("OVER_WAIVE", `Tiền lãi miễn vượt quá lãi đang có (${formatVnd(due)})`, due);
  }
  if (principal > state.principal) {
    throw new DebtError("OVER_WAIVE", `Tiền gốc miễn vượt quá gốc còn lại (${formatVnd(state.principal)})`, state.principal);
  }
  return {
    interestPart: interest,
    principalPart: principal,
    next: { principal: state.principal - principal, unpaidInterest: due - interest, lastDate: onDate },
  };
}

/** Rebuild state from stored events, trusting their recorded interest/principal split. */
export function replay(terms: DebtTerms, events: DebtEvent[]): DebtState {
  // Stable sort: same-day events keep insertion order.
  const ordered = [...events].sort((a, b) => (a.onDate < b.onDate ? -1 : a.onDate > b.onDate ? 1 : 0));
  let state = initialState(terms);
  for (const e of ordered) {
    const due = interestDueAt(state, terms.rateBp, e.onDate);
    state = {
      principal: state.principal - e.principalPart,
      unpaidInterest: due - e.interestPart,
      lastDate: e.onDate,
    };
  }
  return state;
}

export function snapshot(
  terms: DebtTerms,
  events: DebtEvent[],
  asOf: string,
): { principal: number; unpaidInterest: number; runningInterest: number; totalOwed: number; status: "open" | "closed" } {
  const state = replay(terms, events);
  const runningInterest = Math.round(
    accruedInterest(state.principal, terms.rateBp, state.lastDate, asOf) + state.unpaidInterest,
  );
  return {
    principal: state.principal,
    unpaidInterest: state.unpaidInterest,
    runningInterest,
    totalOwed: state.principal + runningInterest,
    status: state.principal === 0 && state.unpaidInterest === 0 ? "closed" : "open",
  };
}

/** Spread one payment across debts, oldest first. Refuses amounts above the combined owed total. */
export function allocatePayment(
  debtsOldestFirst: { id: string; owed: number }[],
  amount: number,
): { debtId: string; amount: number }[] {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new DebtError("NON_POSITIVE", "Số tiền phải lớn hơn 0");
  }
  const totalOwed = debtsOldestFirst.reduce((sum, d) => sum + Math.max(0, d.owed), 0);
  if (amount > totalOwed) {
    throw new DebtError("OVERPAY", `Số tiền vượt quá số còn nợ (${formatVnd(totalOwed)})`, totalOwed);
  }
  const result: { debtId: string; amount: number }[] = [];
  let remaining = amount;
  for (const d of debtsOldestFirst) {
    if (remaining === 0) break;
    const part = Math.min(remaining, Math.max(0, d.owed));
    if (part > 0) {
      result.push({ debtId: d.id, amount: part });
      remaining -= part;
    }
  }
  return result;
}
