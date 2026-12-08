import { createHash, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { runTransaction } from "@/lib/firebase/rtdb";

export const WEB_ORDER_ID_REGEX = /^TG-\d{8}-(?:[A-Z0-9]{6}|[A-F0-9]{32})$/;
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;

interface RateLimitBucket {
  count: number;
  windowStart: number;
}

/**
 * Generates a 256-bit random access token and its SHA-256 hex digest.
 * Only the digest is persisted in RTDB.
 */
export function generateWebOrderToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return { token, tokenHash };
}

/**
 * Constant-time verification of a caller-supplied web order access token.
 */
export function verifyWebOrderToken(
  token: string | null | undefined,
  expectedHash: string | null | undefined
): boolean {
  if (!token || !expectedHash) return false;
  const normalizedToken = token.trim().toLowerCase();
  const normalizedExpected = expectedHash.trim().toLowerCase();
  if (!SHA256_HEX_REGEX.test(normalizedToken) || !SHA256_HEX_REGEX.test(normalizedExpected)) {
    return false;
  }
  const actualHashHex = createHash("sha256").update(normalizedToken).digest("hex");
  const actualBuf = Buffer.from(actualHashHex, "hex");
  const expectedBuf = Buffer.from(normalizedExpected, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Reads the order access token from header `x-order-token` or query param `token`.
 */
export function extractWebOrderToken(request: NextRequest): string | null {
  const headerToken = request.headers.get("x-order-token")?.trim();
  if (headerToken) return headerToken;
  const queryToken = request.nextUrl.searchParams.get("token")?.trim();
  return queryToken || null;
}

/**
 * Extracts a stable client IP identifier for rate limiting.
 */
export function getClientIpKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

const SAFE_SCOPE_REGEX = /^[a-zA-Z0-9_-]+$/;

/**
 * Enforces an RTDB-backed fixed-window rate limit for a named scope.
 */
export async function checkScopedRateLimit(
  scope: string,
  clientKey: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const safeScope = SAFE_SCOPE_REGEX.test(scope) ? scope : "rateLimit";
  const keyHash = createHash("sha256").update(clientKey).digest("hex");
  const path = `${safeScope}/${keyHash}`;
  const now = Date.now();
  let blockedRetrySec = 0;

  const txResult = await runTransaction<RateLimitBucket>(path, (current) => {
    if (!current || now - current.windowStart >= windowMs) {
      return { count: 1, windowStart: now };
    }
    if (current.count >= maxRequests) {
      blockedRetrySec = Math.max(1, Math.ceil((current.windowStart + windowMs - now) / 1000));
      return;
    }
    return { count: current.count + 1, windowStart: current.windowStart };
  });

  if (!txResult.committed) {
    return {
      allowed: false,
      retryAfterSec: blockedRetrySec || Math.ceil(windowMs / 1000),
    };
  }

  return { allowed: true };
}

/**
 * Enforces an RTDB-backed fixed-window rate limit for public web checkouts.
 */
export async function checkWebCheckoutRateLimit(
  clientKey: string,
  maxRequests = 6,
  windowMs = 10 * 60 * 1000
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  return checkScopedRateLimit("webCheckoutRateLimit", clientKey, maxRequests, windowMs);
}
