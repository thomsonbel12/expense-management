import { describe, it, expect } from "vitest";
import { todayVN, monthOf, daysBetween, addDays, lastDayOfMonth, monthParam, dayParam } from "./dates";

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

describe("URL params", () => {
  it("monthParam takes only a plausible YYYY-MM", () => {
    expect(monthParam("2026-12", "2026-01")).toBe("2026-12");
    expect(monthParam("1999-01", "2026-01")).toBe("1999-01");
    expect(monthParam("0001-01", "2026-01")).toBe("2026-01");
    expect(monthParam("9999-12", "2026-01")).toBe("2026-01");
    expect(monthParam("2026-13", "2026-01")).toBe("2026-01");
    expect(monthParam("2026-00", "2026-01")).toBe("2026-01");
    expect(monthParam("2026-1", "2026-01")).toBe("2026-01");
    expect(monthParam(undefined, "2026-01")).toBe("2026-01");
  });
  it("dayParam takes only a real day of the month", () => {
    expect(dayParam("2026-02-28", "2026-02")).toBe("2026-02-28");
    expect(dayParam("2026-02-30", "2026-02")).toBeNull();
    expect(dayParam("2026-02-00", "2026-02")).toBeNull();
    expect(dayParam("2026-03-01", "2026-02")).toBeNull();
    expect(dayParam("2026-02-1", "2026-02")).toBeNull();
    expect(dayParam(undefined, "2026-02")).toBeNull();
    expect(dayParam("2024-02-29", "2024-02")).toBe("2024-02-29");
  });
});
