import {
  DebtError,
  allocatePayment,
  applyWaiver,
  replay,
  snapshot,
  splitPayment,
  type DebtEvent,
  type DebtTerms,
} from "@/lib/debt/debt";
import { formatVnd } from "@/lib/money";

export type TxnKind = "expense" | "income";
export type DebtDirection = "lent" | "borrowed";
export type TxnSource = "text" | "receipt" | "manual" | "recurring";

export type EntryDraft =
  | {
      type: "transaction";
      kind: TxnKind;
      categoryId: string;
      amount: number;
      date: string;
      note: string;
      receiptPath?: string;
      source: TxnSource;
      recurringItemId?: string;
      /** paid with this card (expenses only): the expense also opens a debt on the card */
      cardId?: string;
    }
  | {
      type: "debt_open";
      direction: DebtDirection;
      person: string;
      principal: number;
      ratePercent: number;
      date: string;
      note: string;
      /** Tiền đi qua tài khoản: the principal moves the account balance */
      cash: boolean;
      /** Giữ hộ (borrowed only, no interest) */
      held?: boolean;
      /** hạn trả (optional) */
      dueDate?: string;
    }
  | {
      type: "debt_payment";
      direction: DebtDirection;
      person: string;
      amount: number;
      date: string;
      note: string;
      /** Tiền đi qua tài khoản: the principal moves the account balance */
      cash: boolean;
    };

/** Editable fields of an existing (non-debt) transaction. */
export type TxnDraft = { kind: TxnKind; categoryId: string; amount: number; date: string; note: string };

export type OpenDebt = {
  id: string;
  person: string;
  direction: DebtDirection;
  terms: DebtTerms;
  events: DebtEvent[];
  /** set on card debts: they never take the cash flag (card payments reach the balance on their own) */
  cardId?: string | null;
  /** null on a card debt added by hand or attached later: no expense of its own, so paying it takes money from Tài khoản */
  purchaseTransactionId?: string | null;
};

/** Does a payment on this debt move Tài khoản? A card purchase never (its payment reaches the balance on its own). */
function paidFromAccount(debt: OpenDebt, cash: boolean): boolean {
  return debt.cardId ? debt.purchaseTransactionId === null : cash;
}

/** Rows handed to the `commit_entry` Postgres function (snake_case = column names). */
export type PlannedTransaction = {
  kind: TxnKind;
  category_id: string;
  amount: number;
  occurred_on: string;
  note: string;
  receipt_path: string | null;
  source: TxnSource;
  recurring_item_id: string | null;
};

export type PlannedDebt = {
  direction: DebtDirection;
  person: string;
  principal: number;
  rate_bp: number;
  start_date: string;
  note: string;
  /** the card this debt belongs to (migration 0008) */
  card_id?: string;
  /** 0-based index of the plan's transaction this debt is the card purchase of */
  purchase_ref?: number;
  cash?: boolean;
  due_date?: string;
};

export type PlannedInterestTransaction = {
  kind: TxnKind;
  category_id: string;
  amount: number;
  occurred_on: string;
  note: string;
  /** interest of a payment that did not go through the account: counted in the month, not the balance */
  off_balance: boolean;
};

export type PlannedDebtEvent = {
  debt_id: string;
  kind: "payment" | "adjustment";
  on_date: string;
  amount: number;
  interest_part: number;
  principal_part: number;
  note: string;
  cash: boolean;
  /** recorded with source "debt", linked to this event */
  interest_transaction: PlannedInterestTransaction | null;
};

export type CommitPlan = {
  inserts: {
    debts?: PlannedDebt[];
    debtEvents?: PlannedDebtEvent[];
    transactions?: PlannedTransaction[];
  };
};

export class EntryError extends Error {
  code: "NO_DEBT" | "FUTURE_DATE";
  constructor(code: "NO_DEBT" | "FUTURE_DATE", message: string) {
    super(message);
    this.name = "EntryError";
    this.code = code;
  }
}

export const FUTURE_DATE_MESSAGE = "Ngày này chưa tới, bạn chọn hôm nay hoặc trước đó nhé";

/** Debt payments and waivers happen on a real day: never after today (Vietnam time). */
export function assertNotAfterToday(date: string, today: string): void {
  if (date > today) throw new EntryError("FUTURE_DATE", FUTURE_DATE_MESSAGE);
}

/** Name key for matching debt people: case-, diacritic- and spacing-insensitive. */
export function normalizePerson(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Turns a confirmed entry into the rows to insert. Debt payments are matched to the
 * person's open debts in the same direction, oldest first, and split interest-first.
 * Throws DebtError (OVERPAY with `owed`, BACKDATED, NON_POSITIVE) or EntryError (NO_DEBT).
 */
export function planCommit(
  draft: EntryDraft,
  openDebts: OpenDebt[],
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
  cards: { id: string; name: string }[] = [],
): CommitPlan {
  switch (draft.type) {
    case "transaction": {
      const card = draft.kind === "expense" && draft.cardId !== undefined ? cards.find((c) => c.id === draft.cardId) : undefined;
      if (draft.kind === "expense" && draft.cardId !== undefined && !card) {
        throw new EntryError("NO_DEBT", "Không tìm thấy thẻ này");
      }
      return {
        inserts: {
          ...(card
            ? {
                debts: [
                  {
                    direction: "borrowed" as const,
                    person: card.name.trim(),
                    principal: draft.amount,
                    rate_bp: 0,
                    start_date: draft.date,
                    note: draft.note.trim(),
                    card_id: card.id,
                    purchase_ref: 0,
                  },
                ],
              }
            : {}),
          transactions: [
            {
              kind: draft.kind,
              category_id: draft.categoryId,
              amount: draft.amount,
              occurred_on: draft.date,
              note: draft.note.trim(),
              receipt_path: draft.receiptPath ?? null,
              source: draft.source,
              recurring_item_id: draft.recurringItemId ?? null,
            },
          ],
        },
      };
    }

    case "debt_open":
      return {
        inserts: {
          debts: [
            {
              direction: draft.direction,
              person: draft.person.trim(),
              principal: draft.principal,
              rate_bp: draft.held ? 0 : Math.round(draft.ratePercent * 100),
              start_date: draft.date,
              note: draft.note.trim(),
              cash: draft.cash,
              ...(draft.held && draft.direction === "borrowed" ? { held: true } : {}),
              ...(draft.dueDate ? { due_date: draft.dueDate } : {}),
            },
          ],
        },
      };

    case "debt_payment":
      return { inserts: { debtEvents: planPayment(draft, openDebts, categoryIds) } };
  }
}

function planPayment(
  draft: Extract<EntryDraft, { type: "debt_payment" }>,
  openDebts: OpenDebt[],
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
): PlannedDebtEvent[] {
  const key = normalizePerson(draft.person);
  const matching = openDebts
    .filter((d) => d.direction === draft.direction && normalizePerson(d.person) === key)
    .map((d) => ({ debt: d, state: replay(d.terms, d.events) }))
    .filter(({ debt, state }) => snapshot(debt.terms, debt.events, state.lastDate).status === "open")
    // stable: same start date keeps the caller's (creation) order
    .sort((a, b) => (a.debt.terms.startDate < b.debt.terms.startDate ? -1 : a.debt.terms.startDate > b.debt.terms.startDate ? 1 : 0));

  if (matching.length === 0) {
    throw new EntryError("NO_DEBT", `Không có khoản nợ nào đang mở với ${draft.person.trim()}`);
  }
  // the name as written in Sổ nợ, not as typed
  return planPaymentOn(matching, matching[0].debt.person.trim(), draft, categoryIds);
}

type Matching = { debt: OpenDebt; state: ReturnType<typeof replay> }[];

/** Spread one payment over `matching` (already filtered and ordered oldest first). */
function planPaymentOn(
  matching: Matching,
  person: string,
  draft: { direction: DebtDirection; amount: number; date: string; note: string; cash: boolean },
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
): PlannedDebtEvent[] {
  for (const { state } of matching) {
    if (draft.date < state.lastDate) {
      const [y, m, d] = state.lastDate.split("-");
      throw new DebtError("BACKDATED", `Ngày trả không được trước ${d}/${m}/${y}`);
    }
  }

  let allocations: { debtId: string; amount: number }[];
  try {
    allocations = allocatePayment(
      matching.map(({ debt }) => ({ id: debt.id, owed: snapshot(debt.terms, debt.events, draft.date).totalOwed })),
      draft.amount,
    );
  } catch (e) {
    if (e instanceof DebtError && e.code === "OVERPAY" && e.owed !== undefined) {
      throw new DebtError("OVERPAY", `${person} chỉ còn nợ ${formatVnd(e.owed)}`, e.owed);
    }
    throw e;
  }

  return allocations.map(({ debtId, amount }) => {
    const { debt, state } = matching.find((m) => m.debt.id === debtId)!;
    const { interestPart, principalPart } = splitPayment(state, debt.terms.rateBp, draft.date, amount);
    const lent = draft.direction === "lent";
    const cash = paidFromAccount(debt, draft.cash);
    return {
      debt_id: debtId,
      kind: "payment",
      on_date: draft.date,
      amount,
      interest_part: interestPart,
      principal_part: principalPart,
      note: draft.note.trim(),
      cash,
      interest_transaction:
        interestPart > 0
          ? {
              kind: lent ? "income" : "expense",
              category_id: lent ? categoryIds.lai_cho_muon : categoryIds.lai_di_vay,
              amount: interestPart,
              occurred_on: draft.date,
              note: lent ? `Lãi ${person} trả` : `Lãi trả ${person}`,
              off_balance: !cash && !debt.cardId,
            }
          : null,
    };
  });
}

/**
 * One payment spread over `debts` (open ones started by `date`), oldest first, with the same rules
 * as a typed payment (no backdating, no paying more than is owed: "{name} chỉ còn nợ …").
 */
export function planPaymentGroup(
  debts: OpenDebt[],
  name: string,
  direction: DebtDirection,
  amount: number,
  date: string,
  note: string,
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
  cash: boolean,
): PlannedDebtEvent[] {
  const matching = debts
    .filter((d) => d.terms.startDate <= date)
    .map((d) => ({ debt: d, state: replay(d.terms, d.events) }))
    .filter(({ debt, state }) => snapshot(debt.terms, debt.events, state.lastDate).status === "open")
    .sort((a, b) => (a.debt.terms.startDate < b.debt.terms.startDate ? -1 : a.debt.terms.startDate > b.debt.terms.startDate ? 1 : 0));
  if (matching.length === 0) throw new EntryError("NO_DEBT", `${name.trim()} không còn nợ`);
  return planPaymentOn(matching, name.trim(), { direction, amount, date, note, cash }, categoryIds);
}

/** Trả thẻ: one payment over a card's debts, oldest first. */
export function planCardPayment(
  card: { name: string },
  cardDebts: OpenDebt[],
  amount: number,
  date: string,
  note: string,
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
): CommitPlan {
  return { inserts: { debtEvents: planPaymentGroup(cardDebts, card.name, "borrowed", amount, date, note, categoryIds, false) } };
}

/**
 * A waiver (bỏ lãi / bỏ gốc) is an `adjustment` event: no cash moves, so no interest transaction.
 * Throws DebtError (OVER_WAIVE with the cap in `owed`, BACKDATED, NON_POSITIVE).
 */
export function planWaiver(
  debt: { id: string; terms: DebtTerms; events: DebtEvent[] },
  date: string,
  waive: { interest: number; principal: number },
  note: string,
): CommitPlan {
  const { interestPart, principalPart } = applyWaiver(replay(debt.terms, debt.events), debt.terms.rateBp, date, waive);
  return {
    inserts: {
      debtEvents: [
        {
          debt_id: debt.id,
          kind: "adjustment",
          on_date: date,
          amount: interestPart + principalPart,
          interest_part: interestPart,
          principal_part: principalPart,
          note: note.trim(),
          cash: false,
          interest_transaction: null,
        },
      ],
    },
  };
}
