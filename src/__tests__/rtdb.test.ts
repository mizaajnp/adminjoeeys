import { describe, it, expect } from "vitest";
import { calculatePayloadHash } from "@/lib/firebase/rtdb";

describe("RTDB Helpers & Hashing", () => {
  it("calculates consistent SHA-256 hash for identical payloads", () => {
    const payload1 = "user@example.com|pass123";
    const payload2 = " user@example.com|pass123\r\n";

    const hash1 = calculatePayloadHash(payload1);
    const hash2 = calculatePayloadHash(payload2);

    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
  });

  it("produces different hash for different payloads", () => {
    const hashA = calculatePayloadHash("userA@example.com|pass123");
    const hashB = calculatePayloadHash("userB@example.com|pass123");

    expect(hashA).not.toBe(hashB);
  });

  it("preserves case sensitivity for license keys", () => {
    const hashUpper = calculatePayloadHash("KEY-ABC-123");
    const hashLower = calculatePayloadHash("key-abc-123");

    expect(hashUpper).not.toBe(hashLower);
  });
});
