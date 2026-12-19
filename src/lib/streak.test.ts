import { describe, expect, it } from "vitest";
import { loggingStreak } from "./streak";

describe("loggingStreak", () => {
  it("counts back from today across a month end", () => {
    expect(loggingStreak(["2026-12-01", "2026-11-30", "2026-11-29", "2026-11-27", "2026-12-01"], "2026-12-01")).toBe(3);
  });
  it("is still alive from yesterday until today is logged", () => {
    expect(loggingStreak(["2026-12-18", "2026-12-17"], "2026-12-19")).toBe(2);
  });
  it("is zero after a missed day", () => {
    expect(loggingStreak(["2026-12-16"], "2026-12-19")).toBe(0);
  });
});
