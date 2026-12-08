import { createHash, timingSafeEqual } from "crypto";

/**
 * Constant-time string comparison using fixed-length SHA-256 digests so
 * length differences or timing variance cannot leak secret characters.
 */
export function safeSecretEquals(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (!provided || !expected) return false;
  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}
