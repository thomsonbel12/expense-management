import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export class DemoForbiddenError extends Error {
  constructor() {
    super("Tài khoản dùng thử không có quyền này");
    this.name = "DemoForbiddenError";
  }
}

export function assertAllowed(
  user: { id: string; isDemo: boolean },
  opts: { forbidDemo?: boolean } = {},
): void {
  if (opts.forbidDemo && user.isDemo) throw new DemoForbiddenError();
}

const COOKIE = "demo_sid";

/** Reads or creates the per-browser demo session id (httpOnly cookie). */
export async function demoSessionId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE)?.value;
  if (existing) return existing;
  const id = randomUUID();
  store.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return id;
}
