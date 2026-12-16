import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "./auth";

describe("isAuthorizedCron", () => {
  const secret = "s3cret-value";

  it("accepts the exact bearer header", () => {
    expect(isAuthorizedCron(`Bearer ${secret}`, secret)).toBe(true);
  });

  it.each([
    ["missing header", null],
    ["wrong secret", "Bearer nope"],
    ["no scheme", secret],
    ["lowercase scheme", `bearer ${secret}`],
    ["prefix of the secret", `Bearer ${secret.slice(0, -1)}`],
    ["extra suffix", `Bearer ${secret}x`],
    ["empty", ""],
  ])("refuses %s", (_, header) => {
    expect(isAuthorizedCron(header, secret)).toBe(false);
  });

  it("never authorizes when the secret is unset or empty", () => {
    expect(isAuthorizedCron("Bearer ", "")).toBe(false);
    expect(isAuthorizedCron("Bearer undefined", undefined)).toBe(false);
  });
});
