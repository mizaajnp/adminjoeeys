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
      sendMessage: vi.fn(async () => ({ message_id: 201 })),
      sendDocument: vi.fn(async () => ({ message_id: 202 })),
    },
  },
}));

vi.mock("@/lib/payment/qrisgate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payment/qrisgate")>()),
  qrisgate: { createPayment: vi.fn(), getPaymentStatus: vi.fn() },
}));

import { qrisgate } from "@/lib/payment/qrisgate";
import { executeFulfillment } from "@/lib/services/fulfillmentService";
import { createOrder, setOrderStatus } from "@/lib/services/orderService";
import { createProduct, updateProduct } from "@/lib/services/productService";
import {
  extractCanvaInviteUrl,
  getProductCanvaInviteUrl,
  isCanvaInviteProduct,
} from "@/lib/store/canvaInvite";
import { POST as webCheckout } from "@/app/api/store/checkout/route";
import { POST as checkWebOrderStatus } from "@/app/api/store/orders/[orderId]/check-status/route";
import {
  GET as getClaim,
  POST as redeemClaim,
} from "@/app/api/store/claim/[token]/route";
import { providerPngDataUrl } from "./fixtures/qrImage";

const BASE_CANVA_URL =
  "https://www.canva.com/brand/join?token=TestInviteToken123&referrer=team-invite";
const ROTATED_CANVA_URL =
  "https://www.canva.com/brand/join?token=RotatedToken456&referrer=team-invite";

beforeEach(() => {
  vi.clearAllMocks();
  memory.reset();
  vi.stubEnv("APP_URL", "https://adminjoeeyss.vercel.app");

  memory.write("products/canva-pro", {
    id: "canva-pro",
    name: "Canva Pro Invit 1 Bulan",
    slug: "canva-pro",
    description: "Invite tim Canva Pro otomatis",
    price: 3000,
    type: "TEXT",
    textPayload: BASE_CANVA_URL,
    active: true,
    createdAt: 1000,
    updatedAt: 1000,
  });

  memory.write("users/777", {
    telegramUserId: "777",
    firstName: "TelegramBuyer",
  });

  let seq = 0;
  vi.mocked(qrisgate.createPayment).mockImplementation(async (input) => ({
    transaction_id: `trx_canva_${++seq}`,
    external_order_id: input.orderId,
    total_amount: input.amount + 5,
    base_amount: input.amount,
    unique_code: 5,
    checkout_url: `https://qrisgate.web.id/pay/trx_canva_${seq}`,
    qr_string: "00020101021226",
    payment_method: input.paymentMethod,
    qr_image_base64: input.includeQrImage ? providerPngDataUrl : null,
    expires_at: new Date(Date.now() + 900_000).toISOString(),
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Canva Invite One-Time Claim Flow", () => {
  it("detects Canva join URLs in standalone or embedded TEXT products only", () => {
    expect(extractCanvaInviteUrl(BASE_CANVA_URL)).toBe(BASE_CANVA_URL);
    expect(
      extractCanvaInviteUrl(`Silakan klik link berikut:\n${BASE_CANVA_URL}\nTerima kasih`)
    ).toBe(BASE_CANVA_URL);
    expect(extractCanvaInviteUrl("https://example.com/brand/join?token=abc")).toBeNull();
    expect(extractCanvaInviteUrl("https://www.canva.com/brand/join?referrer=team-invite")).toBeNull();

    expect(isCanvaInviteProduct({ type: "TEXT", textPayload: BASE_CANVA_URL })).toBe(true);
    expect(isCanvaInviteProduct({ type: "LICENSE_KEY", textPayload: BASE_CANVA_URL })).toBe(false);
    expect(isCanvaInviteProduct({ type: "TEXT", textPayload: "Plain voucher code" })).toBe(false);
  });

  it("requires buyer email at web checkout and mints a one-time claim link after QRIS payment", async () => {
    const missingEmailRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.20",
        },
        body: JSON.stringify({ productId: "canva-pro", quantity: 1 }),
      })
    );
    expect(missingEmailRes.status).toBe(400);

    const checkoutRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.20",
        },
        body: JSON.stringify({
          productId: "canva-pro",
          quantity: 1,
          customerEmail: "Pembeli.Canva@Example.COM",
        }),
      })
    );
    expect(checkoutRes.status).toBe(201);
    const { data: created } = await checkoutRes.json();
    expect(created.customerEmail).toBe("pembeli.canva@example.com");
    expect(memory.read(`orders/${created.orderId}`).customerEmail).toBe(
      "pembeli.canva@example.com"
    );
    expect(qrisgate.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        customerName: "pembeli.canva@example.com",
      })
    );

    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValueOnce({
      transaction_id: "trx_canva_1",
      external_order_id: `••••${created.orderId.slice(-4)}`,
      total_amount: created.totalAmount,
      base_amount: 3000,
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
    const { data: completed } = await paidRes.json();

    expect(completed.status).toBe("COMPLETED");
    expect(completed.claimUrl).toMatch(
      /^https:\/\/adminjoeeyss\.vercel\.app\/claim\/[a-f0-9]{64}$/
    );
    // Raw Canva URL must never leak into deliveredPayload
    expect(completed.deliveredPayload).toContain(completed.claimUrl);
    expect(completed.deliveredPayload).not.toContain("canva.com/brand/join");
    expect(completed.deliveredPayload).not.toContain("TestInviteToken123");

    const claimToken = completed.claimUrl.split("/").pop()!;

    // GET metadata must never reveal targetUrl or burn quota
    const getRes = await getClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`),
      { params: { token: claimToken } }
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.data).toMatchObject({
      orderId: created.orderId,
      customerEmail: "pembeli.canva@example.com",
      maxUses: 1,
      usedCount: 0,
      remainingUses: 1,
      expired: false,
    });
    expect(getJson.data.targetUrl).toBeUndefined();

    // Mismatched email is rejected with 403 without burning quota
    const mismatchRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "orang.lain@example.com" }),
      }),
      { params: { token: claimToken } }
    );
    expect(mismatchRes.status).toBe(403);

    // Admin rotates invite link before buyer clicks Claim -> claim uses latest URL
    memory.write("products/canva-pro/textPayload", ROTATED_CANVA_URL);

    const redeemRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "pembeli.canva@example.com" }),
      }),
      { params: { token: claimToken } }
    );
    expect(redeemRes.status).toBe(200);
    const redeemJson = await redeemRes.json();
    expect(redeemJson.data).toMatchObject({
      redirectUrl: ROTATED_CANVA_URL,
      customerEmail: "pembeli.canva@example.com",
      usedCount: 1,
      maxUses: 1,
      remainingUses: 0,
    });

    // Second redemption fails with 410 Exhausted
    const secondRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "pembeli.canva@example.com" }),
      }),
      { params: { token: claimToken } }
    );
    expect(secondRes.status).toBe(410);
  });

  it("collects and saves buyer email at claim time for Telegram-originated Canva orders", async () => {
    const tgOrder = await createOrder("777", "canva-pro", 1);
    await setOrderStatus(tgOrder.orderId, "PAID", { paidAt: Date.now() });
    const fulfillment = await executeFulfillment(tgOrder.orderId);

    expect(fulfillment.status).toBe("SENT");
    expect(fulfillment.claimUrl).toMatch(
      /^https:\/\/adminjoeeyss\.vercel\.app\/claim\/[a-f0-9]{64}$/
    );
    expect(fulfillment.deliveredPayload).not.toContain("canva.com/brand/join");

    const claimToken = fulfillment.claimUrl!.split("/").pop()!;

    // Must provide email when redeeming a Telegram order that has no pre-registered email
    const noEmailRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: { token: claimToken } }
    );
    expect(noEmailRes.status).toBe(400);

    const okRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "tg.buyer@example.com" }),
      }),
      { params: { token: claimToken } }
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.data.redirectUrl).toBe(BASE_CANVA_URL);
    expect(memory.read(`orders/${tgOrder.orderId}/customerEmail`)).toBe(
      "tg.buyer@example.com"
    );
  });

  it("validates canvaInviteUrl in productService and supports LICENSE_KEY Canva Auto-Claim without manual inventory", async () => {
    await expect(
      createProduct(
        {
          name: "Invalid Canva",
          description: "Bad URL",
          price: 5000,
          type: "TEXT",
          active: true,
          canvaInviteUrl: "https://example.com/not-canva",
        },
        "admin:owner@example.test"
      )
    ).rejects.toThrow("Link undangan Canva");

    const createdProduct = await createProduct(
      {
        name: "Canva Member Pro",
        description: "Aktivasi Canva",
        price: 4000,
        type: "LICENSE_KEY",
        active: true,
        textPayload: "Teks instruksi manual lama ke @irfandita",
        canvaInviteUrl: BASE_CANVA_URL,
      },
      "admin:owner@example.test"
    );
    expect(createdProduct.canvaInviteUrl).toBe(BASE_CANVA_URL);
    expect(isCanvaInviteProduct(createdProduct)).toBe(true);
    expect(getProductCanvaInviteUrl(createdProduct)).toBe(BASE_CANVA_URL);

    // Zero manual inventory exists, yet web checkout succeeds because canvaInviteUrl is set
    const checkoutRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.30",
        },
        body: JSON.stringify({
          productId: createdProduct.id,
          quantity: 1,
          customerEmail: "license.buyer@example.com",
        }),
      })
    );
    expect(checkoutRes.status).toBe(201);
    const { data: created } = await checkoutRes.json();

    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValueOnce({
      transaction_id: "trx_canva_1",
      external_order_id: `••••${created.orderId.slice(-4)}`,
      total_amount: created.totalAmount,
      base_amount: 4000,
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
    const { data: completed } = await paidRes.json();
    expect(completed.status).toBe("COMPLETED");
    expect(completed.claimUrl).toMatch(/\/claim\/[a-f0-9]{64}$/);
    expect(completed.deliveredPayload).not.toContain("@irfandita");
    expect(completed.deliveredPayload).not.toContain("TestInviteToken123");

    // Admin rotates canvaInviteUrl via updateProduct -> claim uses the updated link
    await updateProduct(
      createdProduct.id,
      { canvaInviteUrl: ROTATED_CANVA_URL },
      "admin:owner@example.test"
    );

    const claimToken = completed.claimUrl.split("/").pop()!;
    const redeemRes = await redeemClaim(
      new NextRequest(`https://adminjoeeyss.vercel.app/api/store/claim/${claimToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "license.buyer@example.com" }),
      }),
      { params: { token: claimToken } }
    );
    expect(redeemRes.status).toBe(200);
    const redeemJson = await redeemRes.json();
    expect(redeemJson.data.redirectUrl).toBe(ROTATED_CANVA_URL);

    // Clearing canvaInviteUrl sets it back to null
    const cleared = await updateProduct(
      createdProduct.id,
      { canvaInviteUrl: "" },
      "admin:owner@example.test"
    );
    expect(cleared.canvaInviteUrl).toBeNull();
  });

  it("promotes valid email from customerContact when stale modal omits customerEmail, while rejecting non-email contact", async () => {
    const nonEmailRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.40",
        },
        body: JSON.stringify({
          productId: "canva-pro",
          quantity: 1,
          customerContact: "08123456",
        }),
      })
    );
    expect(nonEmailRes.status).toBe(400);

    const emailContactRes = await webCheckout(
      new NextRequest("https://adminjoeeyss.vercel.app/api/store/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.40",
        },
        body: JSON.stringify({
          productId: "canva-pro",
          quantity: 1,
          customerContact: "ipan@gmail.com",
        }),
      })
    );
    expect(emailContactRes.status).toBe(201);
    const { data: created } = await emailContactRes.json();
    expect(created.customerEmail).toBe("ipan@gmail.com");
    expect(memory.read(`orders/${created.orderId}`).customerEmail).toBe(
      "ipan@gmail.com"
    );
  });
});
