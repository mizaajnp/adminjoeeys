import { describe, it, expect } from "vitest";
import { SESSION_COOKIE_NAME, SESSION_EXPIRES_IN_MS } from "@/lib/auth";

describe("Admin Authentication Layer", () => {
  it("uses defined session cookie name and 5-day expiration", () => {
    expect(SESSION_COOKIE_NAME).toBeDefined();
    expect(typeof SESSION_COOKIE_NAME).toBe("string");
    expect(SESSION_EXPIRES_IN_MS).toBe(5 * 24 * 60 * 60 * 1000);
  });
});
