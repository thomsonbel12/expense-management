import { snapshot, type DebtEvent, type DebtTerms } from "./debt";

export type BookRow = {
  id: string;
  person: string;
  principal: number;
  runningInterest: number;
  ratePercent: number;
  totalOwed: number;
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
};

export type BookView = {
  lent: BookRow[];
  borrowed: BookRow[];
  closedLent: BookRow[];
  closedBorrowed: BookRow[];
  totalOwedToMe: number;
  totalIOwe: number;
};

/** Sổ nợ as of a date: open and closed debts per direction (oldest first) plus the two totals. */
export function bookView(debts: BookDebt[], asOf: string): BookView {
  const view: BookView = { lent: [], borrowed: [], closedLent: [], closedBorrowed: [], totalOwedToMe: 0, totalIOwe: 0 };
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
    };
    const lent = d.direction === "lent";
    if (d.cardId) {
      if (s.status === "open") view.totalIOwe += row.totalOwed;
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
