import { formatVnd } from "@/lib/money";
import type { StoredDebt } from "./loadDebts";

/**
 * With payments already made, the terms may change only while the history still adds up: same rate
 * (past interest splits are stored), start not after the first event, principal not below what was paid.
 */
export function editableWithEvents(debt: StoredDebt, next: { principal: number; rateBp: number; startDate: string }): string | null {
  if (debt.events.length === 0) return null;
  if (next.rateBp !== debt.terms.rateBp) return "Khoản này đã có lần trả, không đổi lãi suất được nữa";
  // paid interest was worked out on the old principal and dates: with a rate they must stay
  if (debt.terms.rateBp > 0 && (next.principal !== debt.terms.principal || next.startDate !== debt.terms.startDate))
    return "Khoản có lãi đã có lần trả, chỉ sửa được ghi chú";
  const first = debt.events.reduce((m, e) => (e.onDate < m ? e.onDate : m), debt.events[0].onDate);
  if (next.startDate > first) return `Ngày bắt đầu không được sau lần trả đầu (${first.split("-").reverse().join("/")})`;
  const paid = debt.events.reduce((sum, e) => sum + e.principalPart, 0);
  if (next.principal < paid) return `Số tiền gốc không được nhỏ hơn phần đã trả (${formatVnd(paid)})`;
  return null;
}

