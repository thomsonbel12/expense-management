import type { SavingsMove } from "@/lib/wallets";
import type { StoredDebt, StoredEvent } from "./loadDebts";

/**
 * Money that moved the account without being income or spending, listed beside the day's transactions:
 * a Sổ nợ entry flagged "Tiền đi qua tài khoản", or a deposit to / withdrawal from savings.
 */
export type DebtCashRow = { key: string; href: string; caption: string; savings?: boolean; occurredOn: string; label: string; amount: number; inflow: boolean };

const DEBT_CAPTION = "Sổ nợ, không tính vào thu chi";

/** The cash-flagged openings and payments (principal only; interest already has its own transaction row). */
export function debtCashRows(debts: StoredDebt[]): DebtCashRow[] {
  return debts.flatMap((d) => {
    const lent = d.direction === "lent";
    return [
      ...(d.cash
        ? [{ key: `open-${d.id}`, href: `/so-no/${d.id}`, caption: DEBT_CAPTION, occurredOn: d.terms.startDate, label: lent ? `Cho ${d.person} mượn` : d.held ? `Giữ hộ ${d.person}` : `Mượn ${d.person}`, amount: d.terms.principal, inflow: !lent }]
        : []),
      ...(d.events as StoredEvent[])
        .filter((e) => e.cash && e.kind === "payment" && e.principalPart > 0)
        .map((e) => ({ key: e.id, href: `/so-no/${d.id}`, caption: DEBT_CAPTION, occurredOn: e.onDate, label: lent ? `${d.person} trả` : d.held ? `Trả lại ${d.person}` : `Trả ${d.person}`, amount: e.principalPart, inflow: lent })),
    ];
  });
}

/** Gửi vào / Rút từ a savings wallet, seen from the account (a deposit leaves it, a withdrawal comes back). */
export function savingsCashRows(moves: SavingsMove[], walletNames: Map<string, string>): DebtCashRow[] {
  return moves
    .filter((m) => m.direction === "deposit" || m.direction === "withdraw")
    .map((m) => {
      const name = walletNames.get(m.walletId) ?? "tiết kiệm";
      const deposit = m.direction === "deposit";
      return {
        key: `save-${m.id}`,
        href: "/vi",
        caption: m.note ? `${m.note}, không tính vào thu chi` : "Tiết kiệm, không tính vào thu chi",
        savings: true,
        occurredOn: m.occurredOn,
        label: deposit ? `Gửi vào ${name}` : `Rút từ ${name}`,
        amount: m.amount,
        inflow: !deposit,
      };
    });
}
