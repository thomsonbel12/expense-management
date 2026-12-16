import { describe, it, expect } from "vitest";
import { addMonthsClamped, accruedInterest } from "./interest";

describe("addMonthsClamped", () => {
  it("clamps to month end and steps from the original date", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2026-01-31", 2)).toBe("2026-03-31");
  });
});

describe("accruedInterest (2tr at 200bp → 40.000/month)", () => {
  it("counts whole months and leftover days / 30", () => {
    expect(accruedInterest(2_000_000, 200, "2026-02-01", "2026-03-01")).toBe(40_000);
    expect(accruedInterest(2_000_000, 200, "2026-02-01", "2026-03-16")).toBe(60_000);
    expect(accruedInterest(2_000_000, 200, "2026-01-01", "2026-01-31")).toBe(40_000); // 30 days /30
    expect(accruedInterest(2_000_000, 200, "2026-01-31", "2026-02-28")).toBe(40_000); // clamped month
  });
  it("is zero for zero days or zero rate", () => {
    expect(accruedInterest(2_000_000, 200, "2026-03-05", "2026-03-05")).toBe(0);
    expect(accruedInterest(2_000_000, 0, "2026-01-01", "2026-06-01")).toBe(0);
  });
});
