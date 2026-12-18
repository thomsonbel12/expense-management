import type { DebtEvent } from "@/lib/debt/debt";
import type { StoredEvent } from "@/lib/debt/loadDebts";
import { EntryError, planPaymentGroup, planWaiver, type OpenDebt, type PlannedDebtEvent } from "./commit";

/** A debt with its stored events (ids, notes, insertion time), as loadDebts gives it. */
export type HistoryDebt = Omit<OpenDebt, "events"> & { events: StoredEvent[] };

/** One row of a history: one event, or one Trả thẻ that wrote an event on several debts. */
export type HistoryGroup = {
  ids: string[];
  kind: "payment" | "adjustment";
  date: string;
  amount: number;
  note: string;
  /** insertion time of its events: orders same-day rows */
  order: string;
  /** the debt of an adjustment (waivers are always on one debt) */
  debtId: string;
  interest: number;
  principal: number;
  /** Tiền đi qua tài khoản (from its first event) */
  cash: boolean;
};

/** History rows, oldest first. `groupPayments` joins the events one Trả thẻ wrote in one statement. */
export function historyGroups(debts: HistoryDebt[], groupPayments: boolean): HistoryGroup[] {
  const groups = new Map<string, HistoryGroup>();
  for (const d of debts) {
    for (const e of d.events) {
      const key = groupPayments && e.kind === "payment" ? `${e.onDate}|${e.createdAt}` : e.id;
      const g = groups.get(key);
      if (g) {
        g.ids.push(e.id);
        g.amount += e.amount;
        g.interest += e.interestPart;
        g.principal += e.principalPart;
      } else {
        groups.set(key, {
          ids: [e.id],
          kind: e.kind,
          date: e.onDate,
          amount: e.amount,
          note: e.note,
          order: e.createdAt,
          debtId: d.id,
          interest: e.interestPart,
          principal: e.principalPart,
          cash: e.cash,
        });
      }
    }
  }
  return [...groups.values()].sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.order < b.order ? -1 : a.order > b.order ? 1 : 0,
  );
}

/**
 * Edit (`patch`) or delete (null) the history row holding `eventId`. Every later row is planned
 * again in order, so interest splits stay right; anything that no longer fits (paying more than is
 * owed, a date before the row it follows) throws DebtError / EntryError and nothing is written.
 * A waiver keeps its amounts: only its date and note can change.
 */
export function planRewrite(
  debts: HistoryDebt[],
  groups: HistoryGroup[],
  eventId: string,
  patch: { amount: number; date: string; note: string; cash: boolean } | null,
  name: string,
  categoryIds: { lai_cho_muon: string; lai_di_vay: string },
): { drop: string[]; inserts: PlannedDebtEvent[] } {
  const at = groups.findIndex((g) => g.ids.includes(eventId));
  if (at === -1) throw new EntryError("NO_DEBT", "Không tìm thấy lần ghi này");
  const tail = groups.slice(at);
  const drop = tail.flatMap((g) => g.ids);
  const target = groups[at];
  const edited = patch ? { ...target, ...(target.kind === "payment" ? { amount: patch.amount } : {}), date: patch.date, note: patch.note, cash: patch.cash } : null;
  // stable: the edited row stays ahead of later rows on the same day
  const redo = [...(edited ? [edited] : []), ...tail.slice(1)].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const dropped = new Set(drop);
  const working: OpenDebt[] = debts.map((d) => ({ ...d, events: d.events.filter((e) => !dropped.has(e.id)) as DebtEvent[] }));
  const direction = debts[0]?.direction ?? "lent";
  const inserts: PlannedDebtEvent[] = [];
  for (const g of redo) {
    const planned =
      g.kind === "payment"
        ? planPaymentGroup(working, name, direction, g.amount, g.date, g.note, categoryIds, g.cash)
        : planWaiver(working.find((d) => d.id === g.debtId)!, g.date, { interest: g.interest, principal: g.principal }, g.note).inserts.debtEvents!;
    for (const e of planned) {
      working
        .find((d) => d.id === e.debt_id)!
        .events.push({ kind: e.kind, onDate: e.on_date, amount: e.amount, interestPart: e.interest_part, principalPart: e.principal_part });
      inserts.push(e);
    }
  }
  return { drop, inserts };
}
