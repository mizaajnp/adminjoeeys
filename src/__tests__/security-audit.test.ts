import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const memory = vi.hoisted(() => {
  let root: Record<string, any> = {};
  const read = (path: string): any =>
    path.split("/").reduce((value, key) => value?.[key], root) ?? null;
  const write = (path: string, value: any) => {
    const keys = path.split("/");
    let node = root;
    for (const key of keys.slice(0, -1)) node = node[key] ||= {};
    if (value === null) delete node[keys.at(-1)!];
    else node[keys.at(-1)!] = structuredClone(value);
  };
  return {
    read,
    write,
    reset: () => {
      root = {};
    },
    getData: vi.fn(async (path: string) => structuredClone(read(path))),
    updatePaths: vi.fn(async (updates: Record<string, unknown>) => {
      for (const [path, value] of Object.entries(updates)) write(path, value);
    }),
    runTransaction: vi.fn(async (path: string, update: (value: any) => any) => {
      const next = update(structuredClone(read(path)));
      if (next === undefined) {
        return { committed: false, snapshot: structuredClone(read(path)) };
      }
      write(path, next);
      return { committed: true, snapshot: structuredClone(read(path)) };
    }),
  };
});

const authMocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  createSessionCookie: vi.fn(async () => "session_cookie_value"),
  verifySessionCookie: vi.fn(),
}));

vi.mock("@/lib/firebase/rtdb", () => ({
  ...memory,
  getUnprocessedEvents: vi.fn(async () => ({})),
  logAudit: vi.fn(async () => {}),
}));

vi.mock("@/lib/firebase/admin", () => ({
  getAdminAuth: () => authMocks,
}));

vi.mock("@/lib/telegram/bot", () => ({
  bot: {
    api: {
      sendMessage: vi.fn(async () => ({ message_id: 301 })),
      sendDocument: vi.fn(async () => ({ message_id: 302 })),
    },
  },
}));

vi.mock("@/lib/payment/qrisgate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payment/qrisgate")>()),
  qrisgate: { createPayment: vi.fn(), getPaymentStatus: vi.fn() },
}));

import { qrisgate } from "@/lib/payment/qrisgate";
import { safeSecretEquals } from "@/lib/security/timing";
import { createOrder, setOrderStatus } from "@/lib/services/orderService";
import { executeFulfillment } from "@/lib/services/fulfillmentService";
import { hashClaimToken } from "@/lib/store/canvaInvite";
import { POST as createSession } from "@/app/api/auth/session/route";
import { POST as webCheckout } from "@/app/api/store/checkout/route";
import { POST as checkWebOrderStatus } from "@/app/api/store/orders/[orderId]/check-status/route";
import { POST as redeemClaim } from "@/app/api/store/claim/[token]/route";
import { providerPngDataUrl } from "./fixtures/qrImage";

beforeEach(() => {
  vi.clearAllMocks();
  memory.reset();
  vi.stubEnv("APP_URL", "https://adminjoeeyss.vercel.app");

  let seq = 0;
  vi.mocked(qrisgate.createPayment).mockImplementation(async (input) => ({
    transaction_id: `trx_sec_${++seq}`,
    external_order_id: input.orderId,
    total_amount: input.amount + 9,
    base_amount: input.amount,
    unique_code: 9,
    checkout_url: `https://qrisgate.web.id/pay/trx_sec_${seq}`,
    qr_string: "00020101021226",
    payment_method: input.paymentMethod,
    qr_image_base64: input.includeQrImage ? providerPngDataUrl : null,
    expires_at: new Date(Date.now() + 900_000).toISOString(),
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Security Audit Hardening", () => {
  it("performs constant-time comparison for webhook/cron secrets", () => {
    expect(safeSecretEquals("my-secret-value-123", "my-secret-value-123")).toBe(true);
    expect(safeSecretEquals("my-secret-value-123", "my-secret-value-124")).toBe(false);
    expect(safeSecretEquals("short", "much-longer-secret")).toBe(false);
    expect(safeSecretEquals("", "expected")).toBe(false);
    expect(safeSecretEquals(null, "expected")).toBe(false);
    expect(safeSecretEquals("provided", undefined)).toBe(false);
  });

  it("rejects session creation with 403 and sets no cookie for non-admin Firebase users", async () => {
    memory.write("admins/owner-uid", {
      email: "owner@example.test",
      role: "OWNER",
      active: true,
      createdAt: 1000,
    });
    authMocks.verifyIdToken.mockResolvedValueOnce({
      uid: "attacker-uid",
      email: "attacker@example.test",
    });

    const res = await createSession(
      new NextRequest("https://adminjoeeyss.vercel.app/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken: "valid_firebase_token" }),
      })
    );

    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(authMocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("throttles rapid check-status calls within 3 seconds to avoid hammering QRISGate", async () => {
    memory.write("products/guide", {
      id: "guide",
      name: "Panduan",
      slug: "guide",
      description: "Digital",
      price: 10000,
      type: "TEXT",
      textPayload: "OK",
      active: true,
      createdAt: 1000,
      updatedAt: 1000,
    });

    const createRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({ productId: "guide", quantity: 1 }),
      })
    );
    const { data: created } = await createRes.json();

    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({
      transaction_id: "trx_sec_1",
      external_order_id: `••••${created.orderId.slice(-4)}`,
      total_amount: created.totalAmount,
      base_amount: 10000,
      status: "PENDING",
      paid_at: null,
    });

    const firstCheck = await checkWebOrderStatus(
      new NextRequest(
        `https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}/check-status`,
        {
          method: "POST",
          headers: { "x-order-token": created.accessToken },
        }
      ),
      { params: { orderId: created.orderId } }
    );
    expect(firstCheck.status).toBe(200);

    const secondImmediateCheck = await checkWebOrderStatus(
      new NextRequest(
        `https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}/check-status`,
        {
          method: "POST",
          headers: { "x-order-token": created.accessToken },
        }
      ),
      { params: { orderId: created.orderId } }
    );
    expect(secondImmediateCheck.status).toBe(200);
    expect(qrisgate.getPaymentStatus).toHaveBeenCalledTimes(1);
  });

  it("rate limits brute-force claim attempts per IP with 429 Retry-After", async () => {
    const rawToken = "a".repeat(64);
    const tokenHash = hashClaimToken(rawToken);
    memory.write(`inviteClaims/${tokenHash}`, {
      tokenHash,
      orderId: "TG-20261208-00000000000000000000000000000001",
      productId: "canva",
      productName: "Canva",
      customerEmail: "owner@example.test",
      maxUses: 1,
      usedCount: 0,
      targetUrl: "https://www.canva.com/brand/join?token=abc&referrer=team-invite",
      createdAt: Date.now(),
      expiresAt: Date.now() + 60_000,
    });

    for (let i = 0; i < 12; i++) {
      const attempt = await redeemClaim(
        new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${rawToken}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "198.51.100.88",
          },
          body: JSON.stringify({ email: "wrong@example.test" }),
        }),
        { params: { token: rawToken } }
      );
      expect(attempt.status).toBe(403);
    }

    const blocked = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${rawToken}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.88",
        },
        body: JSON.stringify({ email: "owner@example.test" }),
      }),
      { params: { token: rawToken } }
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });

  it("releases previously reserved LICENSE_KEY stock when a product is switched to Canva auto-claim before fulfillment", async () => {
    memory.write("products/canva-switched", {
      id: "canva-switched",
      name: "Canva Pro",
      slug: "canva-switched",
      description: "Canva",
      price: 5000,
      type: "LICENSE_KEY",
      active: true,
      createdAt: 1000,
      updatedAt: 1000,
    });
    memory.write("productStats/canva-switched", {
      available: 1,
      reserved: 0,
      sold: 0,
      disabled: 0,
      updatedAt: 1000,
    });
    memory.write("inventory/canva-switched/stk1", {
      id: "stk1",
      productId: "canva-switched",
      payload: "old-dummy-stock",
      payloadHash: "h1",
      status: "AVAILABLE",
      createdAt: 1000,
      updatedAt: 1000,
    });
    memory.write("inventoryByStatus/canva-switched/AVAILABLE", { stk1: true });

    // Order created while product was regular LICENSE_KEY -> reserves stk1
    const order = await createOrder("web_abc123", "canva-switched", 1, {
      source: "WEB",
      customerEmail: "buyer@example.com",
    });
    expect(memory.read("productStats/canva-switched")).toMatchObject({
      available: 0,
      reserved: 1,
      sold: 0,
    });

    // Admin adds canvaInviteUrl before payment settles
    memory.write(
      "products/canva-switched/canvaInviteUrl",
      "https://www.canva.com/brand/join?token=Switched123&referrer=team-invite"
    );

    await setOrderStatus(order.orderId, "PAID", { paidAt: Date.now() });
    const fulfillment = await executeFulfillment(order.orderId);

    expect(fulfillment.status).toBe("SENT");
    expect(fulfillment.claimUrl).toMatch(/\/claim\/[a-f0-9]{64}$/);
    expect(memory.read("productStats/canva-switched")).toMatchObject({
      available: 1,
      reserved: 0,
      sold: 0,
    });
    expect(memory.read("inventory/canva-switched/stk1/status")).toBe("AVAILABLE");
  });
});
