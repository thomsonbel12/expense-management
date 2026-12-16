import { describe, expect, it, vi } from "vitest";
import { consumeQuota, QuotaExceededError } from "./quota";

const mk = (results: boolean[]) => {
  const rpc = vi.fn();
  results.forEach((r) => rpc.mockResolvedValueOnce({ data: r, error: null }));
  return rpc;
};
const deps = (rpc: ReturnType<typeof vi.fn>) => ({
  supabase: { rpc } as never,
  demoSessionId: async () => "sid1",
  today: () => "2026-12-16",
});

describe("consumeQuota", () => {
  it("real user uses the user bucket", async () => {
    const rpc = mk([true]);
    await consumeQuota({ id: "u", isDemo: false }, deps(rpc));
    expect(rpc.mock.calls).toEqual([["consume_ai_quota", { p_bucket: "user", p_day: "2026-12-16" }]]);
  });
  it("demo consumes both buckets", async () => {
    const rpc = mk([true, true]);
    await consumeQuota({ id: "u", isDemo: true }, deps(rpc));
    expect(rpc.mock.calls.map((c) => c[1].p_bucket)).toEqual(["demo", "demo-session:sid1"]);
  });
  it("throws when a bucket is exhausted", async () => {
    await expect(
      consumeQuota({ id: "u", isDemo: true }, deps(mk([true, false]))),
    ).rejects.toBeInstanceOf(QuotaExceededError);
  });
});
