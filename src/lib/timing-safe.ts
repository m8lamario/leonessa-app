import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time string compare via SHA-256 digests (equal length). */
export function timingSafeEqualString(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest) && left.length === right.length;
}
