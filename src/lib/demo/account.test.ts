import { describe, expect, it, vi } from "vitest";
import { findDemoUserId, restoreDemoPassword, signInDemoWithRecovery } from "./account";

describe("signInDemoWithRecovery", () => {
  it("signs in once when the password still works", async () => {
    const signIn = vi.fn().mockResolvedValue({ error: null });
    const restore = vi.fn();
    expect(await signInDemoWithRecovery(signIn, restore)).toBe(true);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(restore).not.toHaveBeenCalled();
  });

  it("restores the password once and retries once after a failed sign-in", async () => {
    const signIn = vi.fn().mockResolvedValueOnce({ error: new Error("Invalid login") }).mockResolvedValueOnce({ error: null });
    const restore = vi.fn().mockResolvedValue(undefined);
    expect(await signInDemoWithRecovery(signIn, restore)).toBe(true);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it("gives up after one retry", async () => {
    const signIn = vi.fn().mockResolvedValue({ error: new Error("Invalid login") });
    const restore = vi.fn().mockResolvedValue(undefined);
    expect(await signInDemoWithRecovery(signIn, restore)).toBe(false);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it("does not retry when restoring fails", async () => {
    const signIn = vi.fn().mockResolvedValue({ error: new Error("Invalid login") });
    const restore = vi.fn().mockRejectedValue(new Error("admin down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await signInDemoWithRecovery(signIn, restore)).toBe(false);
    expect(signIn).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});

function fakeAdmin(opts: { users: { id: string; email: string }[]; isDemo: boolean }) {
  const updateUserById = vi.fn().mockResolvedValue({ error: null });
  const admin = {
    auth: {
      admin: {
        listUsers: vi.fn().mockResolvedValue({ data: { users: opts.users }, error: null }),
        updateUserById,
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { is_demo: opts.isDemo }, error: null }) }),
      }),
    }),
  };
  return { admin: admin as never, updateUserById };
}

describe("demo account (admin)", () => {
  it("finds the demo user by email, case-insensitively", async () => {
    const { admin } = fakeAdmin({ users: [{ id: "x", email: "a@b.c" }, { id: "d", email: "Demo@x.vn" }], isDemo: true });
    expect(await findDemoUserId(admin, "demo@x.vn")).toBe("d");
  });

  it("refuses a user that is not marked is_demo", async () => {
    const { admin } = fakeAdmin({ users: [{ id: "d", email: "demo@x.vn" }], isDemo: false });
    await expect(findDemoUserId(admin, "demo@x.vn")).rejects.toThrow(/is_demo/);
  });

  it("restores the demo password through the admin API", async () => {
    const { admin, updateUserById } = fakeAdmin({ users: [{ id: "d", email: "demo@x.vn" }], isDemo: true });
    await restoreDemoPassword(admin, "demo@x.vn", "secret-pw");
    expect(updateUserById).toHaveBeenCalledWith("d", { password: "secret-pw" });
  });
});
