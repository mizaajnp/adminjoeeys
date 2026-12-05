import { describe, it, expect, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, SESSION_EXPIRES_IN_MS } from "@/lib/auth";
import { middleware } from "@/middleware";

afterEach(() => vi.unstubAllEnvs());

describe("Admin Authentication Layer", () => {
  it("uses defined session cookie name and 5-day expiration", () => {
    expect(SESSION_COOKIE_NAME).toBeDefined();
    expect(typeof SESSION_COOKIE_NAME).toBe("string");
    expect(SESSION_EXPIRES_IN_MS).toBe(5 * 24 * 60 * 60 * 1000);
  });

  it("redirects unauthenticated /admin and /admin/orders requests to /admin/login", () => {
    for (const path of ["/admin", "/admin/orders"]) {
      const req = new NextRequest(`https://store.example${path}`);
      const res = middleware(req);
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/admin/login");
    }
  });

  it("allows /admin/login without a session cookie", () => {
    const req = new NextRequest("https://store.example/admin/login");
    const res = middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("allows /admin when the session cookie is present", () => {
    vi.stubEnv("SESSION_COOKIE_NAME", "store_session");
    const req = new NextRequest("https://store.example/admin", {
      headers: { cookie: "store_session=valid_cookie_token" },
    });
    const res = middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});
