import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/internal/reconcile/route";
import { NextRequest } from "next/server";

describe("Reconciliation & Security Hardening Layer", () => {
  it("rejects unauthorized access when cron secret does not match", async () => {
    process.env.CRON_SECRET = "secret_12345";
    const req = new NextRequest("http://localhost:3000/api/internal/reconcile", {
      headers: {
        authorization: "Bearer wrong_secret",
      },
    });

    const res = await GET(req);
    expect(res.status).toBe(401);
  });
});
