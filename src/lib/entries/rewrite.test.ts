import { describe, expect, it } from "vitest";
import { historyGroups, planRewrite, type HistoryDebt } from "./rewrite";
import { DebtError } from "@/lib/debt/debt";

const cats = { lai_cho_muon: "cat-lai-cho", lai_di_vay: "cat-lai-vay" };
const ev = (id: string, onDate: string, amount: number, interestPart: number, createdAt = `${onDate}T01:00:00Z`) => ({
  id,
  kind: "payment" as const,
  onDate,
  amount,
  interestPart,
  principalPart: amount - interestPart,
  note: "",
  createdAt,
  cash: true,
});

// Tuấn: 10tr at 2%/month from 01/01; 01/02 pays 1tr (interest 200k), 01/03 pays 1tr
const tuan = (): HistoryDebt => ({
  id: "d1",
  person: "Tuấn",
  direction: "lent",
  terms: { principal: 10_000_000, rateBp: 200, startDate: "2026-01-01" },
  events: [ev("e1", "2026-02-01", 1_000_000, 200_000), ev("e2", "2026-03-01", 1_000_000, 184_000)],
});

describe("planRewrite on one debt", () => {
  it("deleting an old payment re-splits the later ones", () => {
    const d = tuan();
    const plan = planRewrite([d], historyGroups([d], false), "e1", null, "Tuấn", cats);
    expect(plan.drop).toEqual(["e1", "e2"]);
    expect(plan.inserts).toHaveLength(1);
    // two months of interest on 10tr are due by 01/03: 400k, so 1tr is 400k interest + 600k principal
    expect(plan.inserts[0]).toMatchObject({ debt_id: "d1", on_date: "2026-03-01", amount: 1_000_000, interest_part: 400_000, principal_part: 600_000 });
    expect(plan.inserts[0].interest_transaction).toMatchObject({ kind: "income", category_id: "cat-lai-cho", amount: 400_000 });
  });

  it("an edit sets its own flag and later rows keep theirs", () => {
    const d = tuan();
    const plan = planRewrite([d], historyGroups([d], false), "e1", { amount: 1_000_000, date: "2026-02-01", note: "", cash: false }, "Tuấn", cats);
    expect(plan.inserts.map((e) => e.cash)).toEqual([false, true]);
  });

  it("editing the latest payment changes only it", () => {
    const d = tuan();
    const plan = planRewrite([d], historyGroups([d], false), "e2", { amount: 500_000, date: "2026-03-01", note: "bớt", cash: true }, "Tuấn", cats);
    expect(plan.drop).toEqual(["e2"]);
    expect(plan.inserts).toEqual([expect.objectContaining({ amount: 500_000, note: "bớt", on_date: "2026-03-01" })]);
  });

  it("refuses an edit that makes a later payment pay more than is owed", () => {
    const d = tuan();
    const groups = historyGroups([d], false);
    expect(() => planRewrite([d], groups, "e1", { amount: 10_000_000, date: "2026-02-01", note: "", cash: true }, "Tuấn", cats)).toThrow(DebtError);
  });

  it("refuses moving a payment before the one it follows", () => {
    const d = tuan();
    expect(() => planRewrite([d], historyGroups([d], false), "e2", { amount: 1_000_000, date: "2026-01-15", note: "", cash: true }, "Tuấn", cats)).toThrow(/Ngày trả không được trước/);
  });
});

describe("planRewrite on a card", () => {
  // two purchases, one Trả thẻ that covered both (same date and statement time = one group)
  const card = (): HistoryDebt[] => [
    { id: "a", person: "HSBC", direction: "borrowed", terms: { principal: 300_000, rateBp: 0, startDate: "2026-12-01" }, events: [ev("pa", "2026-12-10", 300_000, 0, "T1")] },
    { id: "b", person: "HSBC", direction: "borrowed", terms: { principal: 500_000, rateBp: 0, startDate: "2026-12-05" }, events: [ev("pb", "2026-12-10", 200_000, 0, "T1")] },
  ];

  it("groups one Trả thẻ into one history row", () => {
    const groups = historyGroups(card(), true);
    expect(groups).toEqual([expect.objectContaining({ ids: ["pa", "pb"], amount: 500_000, date: "2026-12-10" })]);
  });

  it("deleting it removes every part and inserts nothing", () => {
    const debts = card();
    expect(planRewrite(debts, historyGroups(debts, true), "pb", null, "HSBC", cats)).toEqual({ drop: ["pa", "pb"], inserts: [] });
  });

  it("editing its amount spreads the new amount oldest first", () => {
    const debts = card();
    const plan = planRewrite(debts, historyGroups(debts, true), "pa", { amount: 400_000, date: "2026-12-10", note: "", cash: true }, "HSBC", cats);
    expect(plan.inserts.map((e) => [e.debt_id, e.amount])).toEqual([
      ["a", 300_000],
      ["b", 100_000],
    ]);
  });
});
