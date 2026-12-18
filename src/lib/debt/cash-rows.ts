import type { StoredDebt, StoredEvent } from "./loadDebts";

/** A Sổ nợ entry that moved the account ("Tiền đi qua tài khoản"), shown beside the day's transactions. */
export type DebtCashRow = { key: string; debtId: string; occurredOn: string; label: string; amount: number; inflow: boolean };

/** The cash-flagged openings and payments (principal only; interest already has its own transaction row). */
export function debtCashRows(debts: StoredDebt[]): DebtCashRow[] {
  return debts.flatMap((d) => {
    const lent = d.direction === "lent";
    return [
      ...(d.cash
        ? [{ key: `open-${d.id}`, debtId: d.id, occurredOn: d.terms.startDate, label: lent ? `Cho ${d.person} mượn` : `Mượn ${d.person}`, amount: d.terms.principal, inflow: !lent }]
        : []),
      ...(d.events as StoredEvent[])
        .filter((e) => e.cash && e.kind === "payment" && e.principalPart > 0)
        .map((e) => ({ key: e.id, debtId: d.id, occurredOn: e.onDate, label: lent ? `${d.person} trả` : `Trả ${d.person}`, amount: e.principalPart, inflow: lent })),
    ];
  });
}
