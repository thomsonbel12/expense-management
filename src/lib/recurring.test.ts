import { describe, it, expect } from "vitest";
import { dueDate, dueRecurring, type RecurringItem } from "./recurring";

const item = (id: string, dayOfMonth: number, active = true): RecurringItem => ({
  id, kind: "expense", categoryId: "rent", amount: 1, dayOfMonth, note: "", active,
});

describe("dueDate", () => {
  it("clamps to month end", () => {
    expect(dueDate(item("a", 31), "2026-02")).toBe("2026-02-28");
    expect(dueDate(item("a", 31), "2028-02")).toBe("2028-02-29");
    expect(dueDate(item("a", 5), "2026-12")).toBe("2026-12-05");
  });
});

describe("dueRecurring", () => {
  const items = [item("past", 3), item("today", 16), item("later", 20), item("logged", 1), item("off", 2, false)];
  it("returns active unlogged items due today or earlier", () => {
    const r = dueRecurring(items, new Set(["logged"]), "2026-12-16");
    expect(r.map((i) => i.id)).toEqual(["past", "today"]);
  });
  it("uses clamped due date", () => {
    expect(dueRecurring([item("x", 31)], new Set(), "2026-02-27")).toEqual([]);
    expect(dueRecurring([item("x", 31)], new Set(), "2026-02-28").map((i) => i.id)).toEqual(["x"]);
  });
});
