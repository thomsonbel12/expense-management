import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/**
 * True when the Authorization header is exactly `Bearer <secret>`. Compared in constant time
 * over SHA-256 digests (equal-length buffers), so neither content nor length leaks.
 * An unset or empty secret never authorizes.
 */
export function isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || authorization === null) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`));
}
