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

vi.mock("@/lib/firebase/rtdb", () => ({
  ...memory,
  getUnprocessedEvents: vi.fn(async () => ({})),
  logAudit: vi.fn(async () => {}),
}));

vi.mock("@/lib/telegram/bot", () => ({
  bot: {
    api: {
      sendMessage: vi.fn(async () => ({ message_id: 123 })),
      sendDocument: vi.fn(async () => ({ message_id: 124 })),
    },
  },
}));

vi.mock("@/lib/payment/qrisgate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payment/qrisgate")>()),
  qrisgate: { createPayment: vi.fn(), getPaymentStatus: vi.fn() },
}));

import { bot } from "@/lib/telegram/bot";
import { qrisgate } from "@/lib/payment/qrisgate";
import { generateWebOrderToken, verifyWebOrderToken } from "@/lib/store/webOrderAuth";
import { POST as webCheckout } from "@/app/api/store/checkout/route";
import { GET as getWebOrder } from "@/app/api/store/orders/[orderId]/route";
import { POST as checkWebOrderStatus } from "@/app/api/store/orders/[orderId]/check-status/route";
import { POST as cancelWebOrder } from "@/app/api/store/orders/[orderId]/cancel/route";
import { providerPngDataUrl } from "./fixtures/qrImage";

function seedProducts() {
  memory.write("products/gpt-plus", {
    id: "gpt-plus",
    name: "ChatGPT Plus",
    slug: "gpt-plus",
    description: "Akun siap pakai",
    price: 25000,
    type: "LICENSE_KEY",
    active: true,
    createdAt: 1000,
    updatedAt: 1000,
  });
  memory.write("productStats/gpt-plus", {
    available: 2,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: 1000,
  });
  memory.write("inventory/gpt-plus/stk1", {
    id: "stk1",
    productId: "gpt-plus",
    payload: "email: a@example.com | pass: secret1",
    payloadHash: "hash1",
    status: "AVAILABLE",
    createdAt: 1000,
    updatedAt: 1000,
  });
  memory.write("inventory/gpt-plus/stk2", {
    id: "stk2",
    productId: "gpt-plus",
    payload: "email: b@example.com | pass: secret2",
    payloadHash: "hash2",
    status: "AVAILABLE",
    createdAt: 1000,
    updatedAt: 1000,
  });
  memory.write("inventoryByStatus/gpt-plus/AVAILABLE", {
    stk1: true,
    stk2: true,
  });

  memory.write("products/tg-ebook", {
    id: "tg-ebook",
    name: "Telegram Ebook",
    slug: "tg-ebook",
    description: "Hanya via Telegram",
    price: 15000,
    type: "TELEGRAM_FILE",
    telegramFileId: "file_123",
    active: true,
    createdAt: 1000,
    updatedAt: 1000,
  });
}

function makeCheckoutRequest(body: Record<string, unknown>, ip = "203.0.113.10") {
  return new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  memory.reset();
  vi.stubEnv("APP_URL", "https://adminjoeeyss.vercel.app");
  seedProducts();

  let seq = 0;
  vi.mocked(qrisgate.createPayment).mockImplementation(async (input) => ({
    transaction_id: `trx_web_${++seq}`,
    external_order_id: input.orderId,
    total_amount: input.amount + 17,
    base_amount: input.amount,
    unique_code: 17,
    checkout_url: `https://qrisgate.web.id/pay/trx_web_${seq}`,
    qr_string: "00020101021226",
    payment_method: input.paymentMethod,
    qr_image_base64: input.includeQrImage ? providerPngDataUrl : null,
    expires_at: new Date(Date.now() + 900_000).toISOString(),
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Web Checkout & In-Browser Fulfillment", () => {
  it("generates and verifies 256-bit web order tokens in constant time", () => {
    const { token, tokenHash } = generateWebOrderToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(token).not.toBe(tokenHash);
    expect(verifyWebOrderToken(token, tokenHash)).toBe(true);
    expect(verifyWebOrderToken(token.slice(0, -1) + (token.endsWith("a") ? "b" : "a"), tokenHash)).toBe(false);
    expect(verifyWebOrderToken("short", tokenHash)).toBe(false);
    expect(verifyWebOrderToken(null, tokenHash)).toBe(false);
  });

  it("creates a WEB order with TG- orderId, QRIS image, and keeps TELEGRAM_FILE exclusive to Telegram", async () => {
    const tgFileRes = await webCheckout(
      makeCheckoutRequest({ productId: "tg-ebook", quantity: 1 })
    );
    expect(tgFileRes.status).toBe(400);

    const res = await webCheckout(
      makeCheckoutRequest({
        productId: "gpt-plus",
        quantity: 1,
        customerContact: "08123456789",
      })
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data.orderId).toMatch(/^TG-\d{8}-[A-F0-9]{32}$/);
    expect(json.data.accessToken).toMatch(/^[a-f0-9]{64}$/);
    expect(json.data.totalAmount).toBe(25017);
    expect(json.data.uniqueCode).toBe(17);
    expect(json.data.qrImageBase64).toBe(providerPngDataUrl);
    expect(json.data.deliveredPayload).toBeNull();

    const savedOrder = memory.read(`orders/${json.data.orderId}`);
    expect(savedOrder.source).toBe("WEB");
    expect(savedOrder.customerContact).toBe("08123456789");
    expect(savedOrder.webAccessTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(memory.read("productStats/gpt-plus")).toMatchObject({
      available: 1,
      reserved: 1,
      sold: 0,
    });
    expect(qrisgate.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentMethod: "QRIS",
        includeQrImage: true,
        returnUrl: `https://adminjoeeyss.vercel.app/order/${json.data.orderId}`,
      })
    );
  });

  it("rate limits excessive web checkouts from the same client IP", async () => {
    for (let i = 0; i < 6; i++) {
      // Replenish TEXT product so stock never blocks
      memory.write("products/guide", {
        id: "guide",
        name: "Panduan",
        slug: "guide",
        description: "Akses instan",
        price: 5000,
        type: "TEXT",
        textPayload: "LINK_123",
        active: true,
        createdAt: 1000,
        updatedAt: 1000,
      });
      const ok = await webCheckout(makeCheckoutRequest({ productId: "guide", quantity: 1 }, "198.51.100.9"));
      expect(ok.status).toBe(201);
    }

    const limited = await webCheckout(makeCheckoutRequest({ productId: "guide", quantity: 1 }, "198.51.100.9"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
  });

  it("enforces token verification, hides payload while pending, and fulfills in-browser without calling Telegram", async () => {
    const createRes = await webCheckout(
      makeCheckoutRequest({ productId: "gpt-plus", quantity: 1 })
    );
    const { data: created } = await createRes.json();

    // Missing or wrong token returns 404
    const noTokenRes = await getWebOrder(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}`),
      { params: { orderId: created.orderId } }
    );
    expect(noTokenRes.status).toBe(404);

    const wrongTokenRes = await checkWebOrderStatus(
      new NextRequest(
        `https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}/check-status`,
        {
          method: "POST",
          headers: { "x-order-token": "f".repeat(64) },
        }
      ),
      { params: { orderId: created.orderId } }
    );
    expect(wrongTokenRes.status).toBe(404);

    // Valid token while still pending
    const pendingRes = await getWebOrder(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}`, {
        headers: { "x-order-token": created.accessToken },
      }),
      { params: { orderId: created.orderId } }
    );
    expect(pendingRes.status).toBe(200);
    const pendingJson = await pendingRes.json();
    expect(pendingJson.data.status).toBe("PAYMENT_PENDING");
    expect(pendingJson.data.deliveredPayload).toBeNull();
    expect(pendingJson.data.qrImageBase64).toBe(providerPngDataUrl);

    // QRISGate confirms payment on status check
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValueOnce({
      transaction_id: "trx_web_1",
      external_order_id: `••••${created.orderId.slice(-4)}`,
      total_amount: created.totalAmount,
      base_amount: 25000,
      status: "PAID",
      paid_at: new Date().toISOString(),
    });

    const paidRes = await checkWebOrderStatus(
      new NextRequest(
        `https://adminjoeeyss.vercel.app/api/store/orders/${created.orderId}/check-status`,
        {
          method: "POST",
          headers: { "x-order-token": created.accessToken },
        }
      ),
      { params: { orderId: created.orderId } }
    );
    expect(paidRes.status).toBe(200);
    const paidJson = await paidRes.json();
    expect(paidJson.data.status).toBe("COMPLETED");
    expect(paidJson.data.deliveredPayload).toBe("email: a@example.com | pass: secret1");
    expect(paidJson.data.qrImageBase64).toBeNull();
    expect(memory.read("productStats/gpt-plus")).toMatchObject({
      available: 1,
      reserved: 0,
      sold: 1,
    });
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
    expect(bot.api.sendDocument).not.toHaveBeenCalled();
  });

  it("blocks cancelling while QRIS is still payable, fulfills if already paid, and cancels only when no QR was issued", async () => {
    const res1 = await webCheckout(makeCheckoutRequest({ productId: "gpt-plus", quantity: 1 }));
    const { data: order1 } = await res1.json();

    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValueOnce({
      transaction_id: "trx_web_1",
      external_order_id: `••••${order1.orderId.slice(-4)}`,
      total_amount: order1.totalAmount,
      base_amount: 25000,
      status: "PENDING",
      paid_at: null,
    });

    // Issued QRIS cannot be revoked: return 409 and keep stock reserved
    const blockedCancelRes = await cancelWebOrder(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/orders/${order1.orderId}/cancel`, {
        method: "POST",
        headers: { "x-order-token": order1.accessToken },
      }),
      { params: { orderId: order1.orderId } }
    );
    expect(blockedCancelRes.status).toBe(409);
    expect(memory.read("productStats/gpt-plus")).toMatchObject({
      available: 1,
      reserved: 1,
      sold: 0,
    });

    // Buyer actually paid right before clicking cancel -> fulfills instead of cancelling
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValueOnce({
      transaction_id: "trx_web_1",
      external_order_id: `••••${order1.orderId.slice(-4)}`,
      total_amount: order1.totalAmount,
      base_amount: 25000,
      status: "PAID",
      paid_at: new Date().toISOString(),
    });

    const safeCancelRes = await cancelWebOrder(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/orders/${order1.orderId}/cancel`, {
        method: "POST",
        headers: { "x-order-token": order1.accessToken },
      }),
      { params: { orderId: order1.orderId } }
    );
    expect(safeCancelRes.status).toBe(200);
    const safeCancelJson = await safeCancelRes.json();
    expect(safeCancelJson.data.status).toBe("COMPLETED");
    expect(safeCancelJson.data.deliveredPayload).toBeTruthy();
    expect(bot.api.sendMessage).not.toHaveBeenCalled();

    // Order where QRISGate payment was never issued can be cancelled safely and releases stock
    const { createOrder } = await import("@/lib/services/orderService");
    const { token: unissuedToken, tokenHash: unissuedHash } = generateWebOrderToken();
    const unissuedOrder = await createOrder("web_unissued", "gpt-plus", 1, {
      source: "WEB",
      webAccessTokenHash: unissuedHash,
    });
    expect(memory.read("productStats/gpt-plus")).toMatchObject({
      available: 0,
      reserved: 1,
      sold: 1,
    });

    const cancelUnissuedRes = await cancelWebOrder(
      new NextRequest(
        `https://adminjoeeyss.vercel.app/api/store/orders/${unissuedOrder.orderId}/cancel`,
        {
          method: "POST",
          headers: { "x-order-token": unissuedToken },
        }
      ),
      { params: { orderId: unissuedOrder.orderId } }
    );
    expect(cancelUnissuedRes.status).toBe(200);
    const cancelUnissuedJson = await cancelUnissuedRes.json();
    expect(cancelUnissuedJson.data.status).toBe("CANCELLED");
    expect(memory.read("productStats/gpt-plus")).toMatchObject({
      available: 1,
      reserved: 0,
      sold: 1,
    });
  });
});
