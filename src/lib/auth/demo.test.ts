import { describe, expect, it } from "vitest";
import { assertAllowed, DemoForbiddenError } from "./demo";

describe("assertAllowed", () => {
  const demo = { id: "d", isDemo: true };
  const owner = { id: "o", isDemo: false };

  it("throws for demo when forbidDemo", () => {
    expect(() => assertAllowed(demo, { forbidDemo: true })).toThrow(DemoForbiddenError);
  });
  it("passes for demo when not forbidden", () => {
    expect(() => assertAllowed(demo)).not.toThrow();
    expect(() => assertAllowed(demo, { forbidDemo: false })).not.toThrow();
  });
  it("passes for owner either way", () => {
    expect(() => assertAllowed(owner, { forbidDemo: true })).not.toThrow();
  });
});
