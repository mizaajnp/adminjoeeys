import { createHmac } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A nested in-memory RTDB substitute exercises the real checkout, webhook,
// reconciliation, state transitions and fulfillment without external effects.
const memory = vi.hoisted(() => {
  let root: Record<string, any> = {};
  const read = (path: string): any => path.split("/").reduce((value, key) => value?.[key], root) ?? null;
  const write = (path: string, value: any) => {
    const keys = path.split("/"); let node = root;
    for (const key of keys.slice(0, -1)) node = node[key] ||= {};
    if (value === null) delete node[keys.at(-1)!];
    else node[keys.at(-1)!] = structuredClone(value);
  };
  return { read, write, reset: () => { root = {}; },
    getData: vi.fn(async (path: string) => structuredClone(read(path))),
    updatePaths: vi.fn(async (updates: Record<string, unknown>) => { for (const [path, value] of Object.entries(updates)) write(path, value); }),
    runTransaction: vi.fn(async (path: string, update: (value: any) => any) => {
      const next = update(structuredClone(read(path)));
      if (next === undefined) return { committed: false, snapshot: structuredClone(read(path)) };
      write(path, next); return { committed: true, snapshot: structuredClone(read(path)) };
    }),
  };
});
vi.mock("@/lib/firebase/rtdb", () => ({ ...memory,
  getUnprocessedEvents: vi.fn(async () => Object.fromEntries(Object.entries(memory.read("qrisgateInbox") || {}).filter(([, entry]) => !(entry as { processedAt?: number }).processedAt))),
  logAudit: vi.fn(async () => {}),
}));
vi.mock("@/lib/telegram/bot", () => ({ bot: { api: {
  sendMessage: vi.fn(async () => ({ message_id: 123 })),
  sendDocument: vi.fn(async () => ({ message_id: 124 })),
} } }));
vi.mock("@/lib/auth", () => ({ getVerifiedAdmin: vi.fn(async () => ({ email: "owner@example.test" })) }));
vi.mock("@/lib/payment/qrisgate", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/payment/qrisgate")>(),
  qrisgate: { createPayment: vi.fn(), getPaymentStatus: vi.fn() },
}));

import { qrisgate, QrisgateError } from "@/lib/payment/qrisgate";
import { bot } from "@/lib/telegram/bot";
import { getVerifiedAdmin } from "@/lib/auth";
import { getUnprocessedEvents } from "@/lib/firebase/rtdb";
import { checkoutForTelegramUser, getPaymentByOrderId, initiatePaymentForOrder } from "@/lib/services/paymentService";
import { enqueueQrisgateEvent, processQrisgateInbox, processQrisgateFulfillments, syncQrisgateOrder, withPaymentLock } from "@/lib/services/qrisgateService";
import { reconcilePendingOrders, runPaymentWorkerTick } from "@/lib/services/reconciliationService";
import { retryFulfillment } from "@/lib/services/fulfillmentService";
import { POST as webhook } from "@/app/api/webhooks/qrisgate/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { providerPngDataUrl } from "./fixtures/qrImage";

beforeEach(() => {
  vi.clearAllMocks(); memory.reset();
  vi.stubEnv("BOT_USERNAME", "store_bot");
  vi.stubEnv("QRISGATE_WEBHOOK_SECRET", "test-secret");
  memory.write("users/42", { telegramUserId: "42", firstName: "Buyer" });
  memory.write("products/guide", { id: "guide", name: "Guide", price: 10000, type: "TEXT", active: true, textPayload: "ACCESS" });
  vi.mocked(getVerifiedAdmin).mockResolvedValue({ email: "owner@example.test" } as any);
  vi.mocked(qrisgate.createPayment).mockImplementation(async (input) => ({
    transaction_id: "trx_test", external_order_id: input.orderId,
    total_amount: input.amount + 7, unique_code: 7,
    checkout_url: "https://qrisgate.web.id/pay/trx_test", qr_string: "provider-qr",
    payment_method: input.paymentMethod,
    qr_image_base64: input.includeQrImage ? providerPngDataUrl : null,
    expires_at: new Date(Date.now() + 900_000).toISOString(),
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

async function makeOrder(quantity = 1) {
  return checkoutForTelegramUser("42", "guide", quantity);
}
const paidEvent = (orderId: string, total = 10007) => ({
  event: "payment.paid" as const, transaction_id: "trx_test", external_order_id: orderId,
  total_amount: total, paid_at: new Date().toISOString(),
});
function signedRequest(payload: unknown, options: { ts?: string; sig?: string; deliveryId?: string } = {}) {
  const raw = JSON.stringify(payload);
  const timestamp = options.ts || String(Math.floor(Date.now() / 1000));
  const signature = options.sig || createHmac("sha256", "test-secret").update(`${timestamp}.${raw}`).digest("hex");
  return new NextRequest("https://store.example/api/webhooks/qrisgate", { method: "POST", body: raw,
    headers: { "content-type": "application/json", "x-qrisgate-signature": signature,
      "x-qrisgate-timestamp": timestamp, "x-qrisgate-delivery-id": options.deliveryId || "delivery-1" },
  });
}

describe("Payment worker lease release", () => {
  it.each([false, true])("handles an initial uncached null while releasing a lease (ownership changed: %s)", async (ownershipChanged) => {
    const path = "paymentProcessingLocks/TG-20261124-ABC123";
    const normalTransaction = memory.runTransaction.getMockImplementation()!;
    memory.runTransaction.mockImplementationOnce(normalTransaction).mockImplementationOnce(async (leasePath, update) => {
      expect(update(null)).toBeNull();
      return normalTransaction(leasePath, update);
    });
    await withPaymentLock("TG-20261124-ABC123", async () => {
      if (ownershipChanged) memory.write(path, { token: "another-worker", until: Date.now() + 120000 });
    });
    expect(memory.read(path)).toEqual(ownershipChanged ? { token: "another-worker", until: expect.any(Number) } : null);
  });
});

describe("QRISGate checkout → webhook → durable worker → Telegram", () => {
  it("uses DB prices, persists exact total, and reuses an existing checkout", async () => {
    const { order, payment, checkoutUrl } = await makeOrder(2);
    expect(qrisgate.createPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 20000, customerName: "Buyer", paymentMethod: "ANY" }));
    expect(payment).toMatchObject({ provider: "QRISGATE", externalOrderId: order.orderId, providerOrderId: "trx_test", amount: 20000, totalAmount: 20007, status: "PENDING" });
    expect(memory.read(`orders/${order.orderId}/totalAmount`)).toBe(20007);
    expect((await initiatePaymentForOrder(order.orderId)).checkoutUrl).toBe(checkoutUrl);
    expect(qrisgate.createPayment).toHaveBeenCalledTimes(1);
  });
  it.each([
    [" @store_bot ", "https://store.example/catalog", "https://t.me/store_bot"],
    [" ", " https://store.example/catalog ", "https://store.example/"],
    ["", "", undefined],
    [undefined, undefined, undefined],
    [undefined, "store.example", undefined],
  ])("creates checkout with BOT_USERNAME=%s and APP_URL=%s", async (username, appUrl, returnUrl) => {
    vi.stubEnv("BOT_USERNAME", username);
    vi.stubEnv("APP_URL", appUrl);
    await expect(makeOrder()).resolves.toHaveProperty("payment.status", "PENDING");
    expect(qrisgate.createPayment).toHaveBeenCalledWith(expect.objectContaining({ returnUrl }));
  });
  it.each([1.5, 0, -1, 101])("rejects invalid quantity %s without calling gateway", async (qty) => {
    await expect(makeOrder(qty)).rejects.toThrow();
    expect(qrisgate.createPayment).not.toHaveBeenCalled();
  });
  it("persists the QRIS choice and provider image for Telegram purchases", async () => {
    const { order, payment, qrImageBase64 } = await checkoutForTelegramUser("42", "guide", 2, { paymentMethod: "QRIS" });
    expect(qrisgate.createPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: "QRIS", includeQrImage: true, amount: 20000 }));
    expect(memory.read(`orders/${order.orderId}/paymentMethod`)).toBe("QRIS");
    expect(payment).toMatchObject({ totalAmount: 20007, paymentMethod: "QRIS" });
    expect(qrImageBase64).toBe(providerPngDataUrl);
    expect(memory.read(`paymentMedia/${payment.paymentId}/qrImageBase64`)).toBe(providerPngDataUrl);
    expect(memory.read(`payments/${payment.paymentId}/qrImageBase64`)).toBeNull();
    expect((await initiatePaymentForOrder(order.orderId)).qrImageBase64).toBe(providerPngDataUrl);
    expect(qrisgate.createPayment).toHaveBeenCalledTimes(1);
  });
  it("requests the same QRIS method and image when recovering a timed-out create", async () => {
    vi.mocked(qrisgate.createPayment).mockRejectedValueOnce(new Error("Network timeout"));
    await expect(checkoutForTelegramUser("42", "guide", 1, { paymentMethod: "QRIS" })).rejects.toThrow("Network timeout");
    const [savedOrder] = Object.values(memory.read("orders")) as Array<{ orderId: string }>;
    const recovered = await initiatePaymentForOrder(savedOrder.orderId);
    expect(qrisgate.createPayment).toHaveBeenLastCalledWith(expect.objectContaining({ orderId: savedOrder.orderId, paymentMethod: "QRIS", includeQrImage: true }));
    expect(recovered.qrImageBase64).toBe(providerPngDataUrl);
  });
  it("rejects invalid DB prices before creating a transaction", async () => {
    memory.write("products/guide/price", 1000.5);
    await expect(makeOrder()).rejects.toThrow("integer Rupiah");
    expect(qrisgate.createPayment).not.toHaveBeenCalled();
  });
  it.each([400, 402])("cancels a definitively rejected checkout (%i)", async (status) => {
    vi.mocked(qrisgate.createPayment).mockRejectedValueOnce(new QrisgateError(status));
    await expect(makeOrder()).rejects.toMatchObject({ status });
    expect(Object.values(memory.read("orders"))[0]).toMatchObject({ status: "CANCELLED" });
  });
  it("persists a durable webhook, delivers inline immediately once, and deduplicates retries", async () => {
    const { order } = await makeOrder();
    const response = await webhook(signedRequest(paidEvent(order.orderId)));
    expect(response.status).toBe(200);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
    expect((await getPaymentByOrderId(order.orderId))?.status).toBe("PAID");
    expect(memory.read(`orders/${order.orderId}/paidAt`)).toBeTruthy();
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.api.sendMessage).toHaveBeenCalledWith("42", expect.stringContaining("PEMBAYARAN DITERIMA"), expect.anything());
    const duplicate = await webhook(signedRequest(paidEvent(order.orderId)));
    expect(await duplicate.json()).toMatchObject({ duplicate: true });
    await runPaymentWorkerTick();
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
  });
  it("still returns 200 when inline Telegram delivery fails after durable inbox write, allowing retry", async () => {
    const { order } = await makeOrder();
    vi.mocked(bot.api.sendMessage).mockRejectedValueOnce(new Error("Telegram temporary error"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await webhook(signedRequest(paidEvent(order.orderId)));
      expect(response.status).toBe(200);
      expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
      await retryFulfillment(order.orderId, "admin:test");
      expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
      expect(bot.api.sendMessage).toHaveBeenCalledTimes(2);
    } finally {
      log.mockRestore();
    }
  });
  it("deduplicates concurrent deliveries and different event IDs for one paid order", async () => {
    const { order } = await makeOrder(); const event = paidEvent(order.orderId);
    const created = await Promise.all([enqueueQrisgateEvent("same", event), enqueueQrisgateEvent("same", event)]);
    expect(created.filter(Boolean)).toHaveLength(1);
    await enqueueQrisgateEvent("different", event);
    await processQrisgateInbox();
    await Promise.all([processQrisgateFulfillments(), processQrisgateFulfillments()]);
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
  });
  it("rejects invalid signatures/stale timestamps before touching the DB", async () => {
    const event = paidEvent("TG-20261123-ABC123");
    expect((await webhook(signedRequest(event, { sig: "00".repeat(32) }))).status).toBe(401);
    expect((await webhook(signedRequest(event, { ts: String(Math.floor(Date.now() / 1000) - 301) }))).status).toBe(401);
    expect(memory.runTransaction).not.toHaveBeenCalled();
  });
  it("returns 503 without ACK if durable storage fails", async () => {
    memory.runTransaction.mockRejectedValueOnce(new Error("DB offline"));
    expect((await webhook(signedRequest(paidEvent("TG-20261123-ABC123")))).status).toBe(503);
  });
  it("returns within 3.5 seconds if the database hangs", async () => {
    vi.useFakeTimers();
    memory.runTransaction.mockImplementationOnce(() => new Promise(() => {}));
    const response = webhook(signedRequest(paidEvent("TG-20261123-ABC123")));
    await vi.advanceTimersByTimeAsync(3500);
    expect((await response).status).toBe(503);
  });
  it("accepts body event_id when delivery header is absent", async () => {
    const request = signedRequest({ ...paidEvent("TG-20261123-ABC123"), event_id: "evt/body.id" });
    request.headers.delete("x-qrisgate-delivery-id");
    expect((await webhook(request)).status).toBe(200);
  });
  it.each(["amount", "transaction"])('quarantines a mismatched %s and does not deliver', async (kind) => {
    const { order } = await makeOrder();
    const event = { ...paidEvent(order.orderId), ...(kind === "amount" ? { total_amount: 10000 } : { transaction_id: "trx_foreign" }) };
    await enqueueQrisgateEvent("mismatch", event);
    await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("does not regress a completed order on a late expiration event", async () => {
    const { order } = await makeOrder();
    await enqueueQrisgateEvent("paid", paidEvent(order.orderId)); await runPaymentWorkerTick();
    await enqueueQrisgateEvent("expired", { ...paidEvent(order.orderId), event: "payment.expired" }); await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
  });
  it("handles a late payment after local cancellation without delivering reassigned inventory", async () => {
    const { order } = await makeOrder();
    memory.write(`orders/${order.orderId}/status`, "CANCELLED");
    await enqueueQrisgateEvent("late", paidEvent(order.orderId)); await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect((await getPaymentByOrderId(order.orderId))?.status).toBe("PAID");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("reserves and sells multiple licenses once, and retries a failed Telegram send without counting sales twice", async () => {
    memory.write("products/guide/type", "LICENSE_KEY");
    memory.write("productStats/guide", { available: 2, reserved: 0, sold: 0, disabled: 0 });
    for (const stockId of ["a", "b"]) {
      memory.write(`inventory/guide/${stockId}`, { id: stockId, productId: "guide", status: "AVAILABLE", payload: `account-${stockId}|pass<word>&` });
      memory.write(`inventoryByStatus/guide/AVAILABLE/${stockId}`, true);
    }
    const { order } = await makeOrder(2);
    expect(memory.read("productStats/guide/reserved")).toBe(2);
    vi.mocked(bot.api.sendMessage).mockRejectedValueOnce(new Error("Telegram unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await enqueueQrisgateEvent("license-paid", paidEvent(order.orderId, 20007));
    await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect(memory.read("productStats/guide/sold")).toBe(2);
    await retryFulfillment(order.orderId, "admin:test");
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
    expect(memory.read("productStats/guide/sold")).toBe(2);
    expect(memory.read("productStats/guide/reserved")).toBe(0);
    expect(bot.api.sendMessage).toHaveBeenLastCalledWith("42", expect.stringContaining("pass&lt;word&gt;&amp;"), expect.anything());
    await enqueueQrisgateEvent("license-paid-again", paidEvent(order.orderId, 20007)); await runPaymentWorkerTick();
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(2); // failed attempt + successful retry
    log.mockRestore();
  });
  it("releases reserved licenses only after confirmed expiration", async () => {
    memory.write("products/guide/type", "LICENSE_KEY");
    memory.write("productStats/guide", { available: 1, reserved: 0, sold: 0, disabled: 0 });
    memory.write("inventory/guide/a", { id: "a", productId: "guide", status: "AVAILABLE", payload: "license" });
    memory.write("inventoryByStatus/guide/AVAILABLE/a", true);
    const { order } = await makeOrder();
    await enqueueQrisgateEvent("expired-license", { ...paidEvent(order.orderId), event: "payment.expired" });
    await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("PAYMENT_EXPIRED");
    expect(memory.read("inventory/guide/a/status")).toBe("AVAILABLE");
    expect(memory.read("productStats/guide/reserved")).toBe(0);
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("does not deliver inventory owned by another order", async () => {
    const { order } = await makeOrder();
    memory.write(`orders/${order.orderId}/productTypeSnapshot`, "LICENSE_KEY");
    memory.write(`orders/${order.orderId}/stockIds`, ["foreign"]);
    memory.write("inventory/guide/foreign", { id: "foreign", productId: "guide", status: "SOLD", orderId: "another-order", payload: "SECRET" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await enqueueQrisgateEvent("paid-foreign", paidEvent(order.orderId)); await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("Fallback polling without a webhook", () => {
  it("keeps a pending payment pending when the status API redacts the external order ID", async () => {
    const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId), external_order_id: `••••${order.orderId.slice(-4)}`, status: "PENDING" });
    await syncQrisgateOrder(order.orderId);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("PAYMENT_PENDING");
    expect((await getPaymentByOrderId(order.orderId))?.status).toBe("PENDING");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("fulfills a paid status with a redacted external order ID using the saved transaction binding", async () => {
    const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId), external_order_id: `••••${order.orderId.slice(-4)}`, status: "PAID" });
    await syncQrisgateOrder(order.orderId);
    await processQrisgateFulfillments();
    await syncQrisgateOrder(order.orderId);
    await processQrisgateFulfillments();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
    expect((await getPaymentByOrderId(order.orderId))?.status).toBe("PAID");
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
  });
  it.each(["wrong-suffix", "wrong-transaction", "wrong-total", "missing-order-binding", "wrong-full-id"])("rejects redacted status data with %s", async (kind) => {
    const { order, payment } = await makeOrder();
    const data = { ...paidEvent(order.orderId), external_order_id: `••••${order.orderId.slice(-4)}`, status: "PAID" as const };
    if (kind === "wrong-suffix") data.external_order_id = "••••ZZZZ";
    if (kind === "wrong-transaction") data.transaction_id = "trx_another";
    if (kind === "wrong-total") data.total_amount = 10000;
    if (kind === "missing-order-binding") memory.write(`payments/${payment.paymentId}/externalOrderId`, null);
    if (kind === "wrong-full-id") data.external_order_id = `TG-20000101-${"F".repeat(28)}${order.orderId.slice(-4)}`;
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue(data);
    await syncQrisgateOrder(order.orderId);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("still rejects a signed webhook containing only a redacted external order ID", async () => {
    const { order } = await makeOrder();
    const response = await webhook(signedRequest({ ...paidEvent(order.orderId), external_order_id: `••••${order.orderId.slice(-4)}` }));
    expect(response.status).toBe(400);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("PAYMENT_PENDING");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
  it("still polls and fulfills a paid order when the webhook inbox query fails", async () => {
    vi.useFakeTimers();
    const { order } = await makeOrder();
    vi.mocked(getUnprocessedEvents).mockRejectedValueOnce(new Error("Index not defined"));
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId), status: "PAID" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await vi.advanceTimersByTimeAsync(3000);
      await runPaymentWorkerTick();
      expect(qrisgate.getPaymentStatus).toHaveBeenCalledWith("trx_test");
      expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
      expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
    } finally {
      log.mockRestore();
    }
  });
  it("polls every 3 seconds using the saved transaction ID and fulfills a paid response", async () => {
    vi.useFakeTimers();
    const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId), status: "PENDING" });
    await reconcilePendingOrders(); expect(qrisgate.getPaymentStatus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000); await reconcilePendingOrders();
    expect(qrisgate.getPaymentStatus).toHaveBeenCalledWith("trx_test");
    await vi.advanceTimersByTimeAsync(2999); await reconcilePendingOrders();
    expect(qrisgate.getPaymentStatus).toHaveBeenCalledTimes(1);
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId), status: "PAID" });
    await vi.advanceTimersByTimeAsync(1); await runPaymentWorkerTick();
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("COMPLETED");
    expect(bot.api.sendMessage).toHaveBeenCalledTimes(1);
  });
  it("stops automatic polling after 15 minutes, even when final status lookup fails", async () => {
    vi.useFakeTimers(); const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockRejectedValueOnce(new Error("gateway unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await vi.advanceTimersByTimeAsync(900000); await reconcilePendingOrders();
    await vi.advanceTimersByTimeAsync(60000); await reconcilePendingOrders();
    expect(qrisgate.getPaymentStatus).toHaveBeenCalledTimes(1);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("PAYMENT_PENDING");
    expect((await getPaymentByOrderId(order.orderId))?.pollingStoppedAt).toBeTruthy();
    log.mockRestore();
  });
  it("backs off a 429 and keeps the reservation instead of declaring failure", async () => {
    vi.useFakeTimers(); const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockRejectedValueOnce(new QrisgateError(429, 60000));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await vi.advanceTimersByTimeAsync(3000); await reconcilePendingOrders();
    const payment = await getPaymentByOrderId(order.orderId);
    expect(payment?.nextCheckAt).toBe(Date.now() + 60000);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("PAYMENT_PENDING");
    log.mockRestore();
  });
  it("uses the same ID and amount checks for an explicit status check", async () => {
    const { order } = await makeOrder();
    vi.mocked(qrisgate.getPaymentStatus).mockResolvedValue({ ...paidEvent(order.orderId, 10000), status: "PAID" });
    await syncQrisgateOrder(order.orderId);
    expect(memory.read(`orders/${order.orderId}/status`)).toBe("MANUAL_REVIEW");
    expect(bot.api.sendMessage).not.toHaveBeenCalled();
  });
});

describe("Admin-assisted checkout endpoint", () => {
  const request = (body: unknown) => new NextRequest("https://store.example/api/checkout", { method: "POST", body: JSON.stringify(body) });
  it("requires an authenticated admin", async () => {
    vi.mocked(getVerifiedAdmin).mockResolvedValueOnce(null);
    expect((await checkout(request({}))).status).toBe(401);
    expect(qrisgate.createPayment).not.toHaveBeenCalled();
  });
  it("returns a checkout URL and the exact database-derived payable total", async () => {
    const response = await checkout(request({ telegramUserId: "42", items: [{ productId: "guide", quantity: 2 }] }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { checkout_url: "https://qrisgate.web.id/pay/trx_test", total_amount: 20007, unique_code: 7 } });
  });
  it("rejects browser-supplied prices", async () => {
    expect((await checkout(request({ telegramUserId: "42", items: [{ productId: "guide", quantity: 2, amount: 1 }] }))).status).toBe(400);
    expect(qrisgate.createPayment).not.toHaveBeenCalled();
  });
});
