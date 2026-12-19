import { snapshot, type DebtEvent, type DebtTerms } from "./debt";

export type BookRow = {
  id: string;
  person: string;
  principal: number;
  runningInterest: number;
  ratePercent: number;
  totalOwed: number;
  /** hạn trả, and whether it has passed while something is still owed */
  dueDate: string | null;
  overdue: boolean;
};

export type BookDebt = {
  id: string;
  direction: "lent" | "borrowed";
  person: string;
  terms: DebtTerms;
  events: DebtEvent[];
  createdAt: string;
  /** set when the debt is a card's (migration 0008); such debts show under the card, not in Đi mượn */
  cardId?: string | null;
  /** Giữ hộ: listed on its own, not in "Mình đang nợ" */
  held?: boolean;
  dueDate?: string | null;
};

export type BookView = {
  lent: BookRow[];
  borrowed: BookRow[];
  closedLent: BookRow[];
  closedBorrowed: BookRow[];
  held: BookRow[];
  closedHeld: BookRow[];
  totalHeld: number;
  totalOwedToMe: number;
  totalIOwe: number;
};

/** Sổ nợ as of a date: open and closed debts per direction (oldest first) plus the two totals. */
export function bookView(debts: BookDebt[], asOf: string): BookView {
  const view: BookView = { lent: [], borrowed: [], closedLent: [], closedBorrowed: [], held: [], closedHeld: [], totalHeld: 0, totalOwedToMe: 0, totalIOwe: 0 };
  const ordered = [...debts].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  for (const d of ordered) {
    const s = snapshot(d.terms, d.events, asOf);
    const row: BookRow = {
      id: d.id,
      person: d.person,
      principal: s.principal,
      runningInterest: s.runningInterest,
      ratePercent: d.terms.rateBp / 100,
      totalOwed: s.totalOwed,
      dueDate: d.dueDate ?? null,
      overdue: s.status === "open" && !!d.dueDate && d.dueDate < asOf,
    };
    const lent = d.direction === "lent";
    if (d.cardId) {
      if (s.status === "open") view.totalIOwe += row.totalOwed;
      continue;
    }
    if (d.held) {
      if (s.status === "closed") view.closedHeld.push(row);
      else {
        view.held.push(row);
        view.totalHeld += row.totalOwed;
      }
      continue;
    }
    if (s.status === "closed") {
      (lent ? view.closedLent : view.closedBorrowed).push(row);
    } else if (lent) {
      view.lent.push(row);
      view.totalOwedToMe += row.totalOwed;
    } else {
      view.borrowed.push(row);
      view.totalIOwe += row.totalOwed;
    }
  }
  return view;
}
