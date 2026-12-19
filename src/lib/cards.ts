import { lastDayOfMonth } from "@/lib/dates";
import { snapshot } from "@/lib/debt/debt";
import type { StoredDebt } from "@/lib/debt/loadDebts";
import { formatVnd } from "@/lib/money";

/** A credit card or pay-later wallet (table `cards`, migration 0008). */
export type Card = { id: string; name: string; dueDay: number | null; lateRateBp: number; createdAt: string };

export type CardSummary = Card & { owed: number; nextDue: string | null; openDebtIds: string[] };

export type DueReminder = { cardId: string; name: string; dueDate: string; owed: number };

/** Days a reminder shows before the due date (and on it). */
export const REMIND_DAYS = 3;

function dayIn(month: string, day: number): string {
  return `${month}-${String(Math.min(day, lastDayOfMonth(month))).padStart(2, "0")}`;
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** The next date a payment is due: this month's `dueDay` (clamped to the month's end), else next month's. */
export function nextDueDate(dueDay: number, today: string): string {
  const month = today.slice(0, 7);
  const here = dayIn(month, dueDay);
  return here >= today ? here : dayIn(nextMonth(month), dueDay);
}

/** Each card with what is owed on it as of `asOf` (open debts only), in creation order. */
export function cardSummaries(cards: Card[], debts: StoredDebt[], asOf: string): CardSummary[] {
  return [...cards]
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
    .map((c) => {
      let owed = 0;
      const openDebtIds: string[] = [];
      for (const d of debts) {
        if (d.cardId !== c.id) continue;
        const s = snapshot(d.terms, d.events, asOf);
        if (s.status === "closed") continue;
        owed += s.totalOwed;
        openDebtIds.push(d.id);
      }
      return { ...c, owed, nextDue: c.dueDay === null ? null : nextDueDate(c.dueDay, asOf), openDebtIds };
    });
}

function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Cards to pay soon: owed > 0, a due day set, and the due date within REMIND_DAYS (today included). */
export function dueReminders(summaries: CardSummary[], today: string): DueReminder[] {
  return summaries.flatMap((s) => {
    if (s.dueDay === null || s.owed <= 0) return [];
    const dueDate = nextDueDate(s.dueDay, today);
    return daysUntil(today, dueDate) <= REMIND_DAYS ? [{ cardId: s.id, name: s.name, dueDate, owed: s.owed }] : [];
  });
}

/**
 * Whether an edit to a card purchase must be refused: once its debt has any event (a payment or a
 * waiver), the amount, date and card are history and the purchase cannot be deleted. Note and
 * category stay editable.
 */
export function purchaseEditBlocked(
  linkedDebtEventCount: number,
  change: { amount?: boolean; date?: boolean; card?: boolean; delete?: boolean },
): boolean {
  return linkedDebtEventCount > 0 && Boolean(change.amount || change.date || change.card || change.delete);
}

/** "thẻ HSBC", but a card already named "Thẻ tín dụng" is not "thẻ Thẻ tín dụng". */
export function cardPhrase(name: string): string {
  const n = name.trim();
  return /^thẻ(\s|$)/iu.test(n) ? n : `thẻ ${n}`;
}

/** "Món này đã trả một phần qua thẻ {tên}. Xoá lần trả trong thẻ trước." */
export function paidPurchaseMessage(cardName: string): string {
  return `Món này đã trả một phần qua thẻ ${cardName.trim()}. Xoá lần trả trong thẻ trước.`;
}

/** The card debt an expense opened: its card (null once the card was deleted) and how many events it has. */
export type PurchaseLink = { cardId: string | null; cardName: string; events: number };

/**
 * What an edit does to a card purchase: refused (paid on, and amount, date or card would change), or
 * the card it ends on (`cardId` undefined keeps it, null is Tài khoản; income never stays on a card).
 */
export function purchaseEdit(
  link: PurchaseLink | null,
  current: { amount: number; date: string },
  draft: { kind: "expense" | "income"; amount: number; date: string; cardId?: string | null },
): { ok: true; newCard: string | null; change: { amount: boolean; date: boolean; card: boolean } } | { ok: false; error: string } {
  const oldCard = link?.cardId ?? null;
  const newCard = draft.kind === "income" ? null : draft.cardId === undefined ? oldCard : draft.cardId;
  const change = { amount: current.amount !== draft.amount, date: current.date !== draft.date, card: newCard !== oldCard };
  if (link && purchaseEditBlocked(link.events, change)) return { ok: false, error: paidPurchaseMessage(link.cardName) };
  return { ok: true, newCard, change };
}

/** What paying every card off would take out of the account, and the nearest due date. Null when nothing is owed. */
export function upcomingCharge(cards: CardSummary[]): { amount: number; due: string | null } | null {
  const owing = cards.filter((c) => c.owed > 0);
  if (owing.length === 0) return null;
  const dues = owing.map((c) => c.nextDue).filter((d): d is string => d !== null).sort();
  return { amount: owing.reduce((s, c) => s + c.owed, 0), due: dues[0] ?? null };
}

/** "Đang nợ 500.000đ · hạn 05/01" */
export function upcomingText(u: { amount: number; due: string | null }): string {
  return `Đang nợ ${formatVnd(u.amount)}${u.due ? ` · hạn ${u.due.slice(8)}/${u.due.slice(5, 7)}` : ""}`;
}
