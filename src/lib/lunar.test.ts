import { describe, expect, it } from "vitest";
import { lunarLabel, toLunar } from "./lunar";

describe("toLunar", () => {
  it("finds Tết", () => {
    expect(toLunar("2025-01-29")).toEqual({ day: 1, month: 1, year: 2025, leap: false });
    expect(toLunar("2026-02-17")).toEqual({ day: 1, month: 1, year: 2026, leap: false });
    expect(toLunar("2027-02-06")).toEqual({ day: 1, month: 1, year: 2027, leap: false });
  });
  it("the day before Tết is the last of month 12 of the year before", () => {
    expect(toLunar("2026-02-16")).toMatchObject({ month: 12, year: 2025 });
  });
  it("Trung thu and a leap month", () => {
    expect(toLunar("2026-09-25")).toMatchObject({ day: 15, month: 8 });
    // 2025 had a leap 6th month starting 25/7/2025
    expect(toLunar("2025-07-25")).toEqual({ day: 1, month: 6, year: 2025, leap: true });
  });
  it("labels the first of a month with its number", () => {
    expect(lunarLabel(toLunar("2026-02-17"))).toBe("1/1");
    expect(lunarLabel(toLunar("2025-07-25"))).toBe("1/6N");
    expect(lunarLabel(toLunar("2026-09-25"))).toBe("15");
  });
});
