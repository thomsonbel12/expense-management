import { describe, it, expect } from "vitest";
import { todayVN, monthOf, daysBetween, addDays, lastDayOfMonth } from "./dates";

describe("dates", () => {
  it("uses Vietnam day", () => {
    expect(todayVN(new Date("2026-12-15T17:30:00Z"))).toBe("2026-12-16"); // 00:30 VN
    expect(todayVN(new Date("2026-12-16T16:59:00Z"))).toBe("2026-12-16");
  });
  it("date math", () => {
    expect(daysBetween("2026-02-01", "2026-03-01")).toBe(28);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(lastDayOfMonth("2028-02")).toBe(29);
    expect(monthOf("2026-12-16")).toBe("2026-12");
  });
});
