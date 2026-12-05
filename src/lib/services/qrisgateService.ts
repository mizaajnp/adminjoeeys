import { createHash, randomUUID } from "crypto";
import { getData, getUnprocessedEvents, runTransaction, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { qrisgate, type QrisgateEvent, type QrisgateTransaction } from "@/lib/payment/qrisgate";
import { getOrderById, setOrderStatus } from "./orderService";
import { getPaymentByOrderId } from "./paymentService";
import type { PaymentRecord, FulfillmentRecord, Order } from "@/types/database";

interface InboxEntry {
  eventId: string;
  payload: QrisgateEvent;
  receivedAt: number;
  processedAt: number | null;
}
interface FulfillmentJob { orderId: string; createdAt: number }
interface Lease { token: string; until: number }

export async function withPaymentLock<T>(orderId: string, work: () => Promise<T>): Promise<T> {
  const token = randomUUID();
  const now = Date.now();
  const path = `paymentProcessingLocks/${orderId}`;
  const result = await runTransaction<Lease>(path, (current) => {
    if (current && current.until > now) return;
    return { token, until: now + 120_000 };
  });
  if (!result.committed) throw new Error("PAYMENT_BUSY");
  try { return await work(); }
  finally {
    // Firebase may first invoke this callback with an uncached null value.
    // Returning undefined there aborts before reading the server's real lease.
    // Proposing null lets Firebase retry against the current server value;
    // abort only when that value belongs to another worker.
    await runTransaction<Lease>(path, (current) => {
      if (current && current.token !== token) return;
      return null;
    });
  }
}

/** Durable inbox is the ACK boundary: no provider calls or Telegram delivery here. */
export async function enqueueQrisgateEvent(eventId: string, payload: QrisgateEvent): Promise<boolean> {
  const key = createHash("sha256").update(eventId).digest("hex");
  const result = await runTransaction<InboxEntry>(`qrisgateInbox/${key}`, (current) => {
    if (current) return;
    return { eventId, payload, receivedAt: Date.now(), processedAt: null };
  });
  return result.committed;
}

/** Called only under the per-order lock shared by webhook and polling. */
async function applyStatus(
  order: Order, payment: PaymentRecord, data: QrisgateTransaction,
  source: "WEBHOOK" | "STATUS_API" = "WEBHOOK"
): Promise<void> {
  // The status endpoint redacts external_order_id as four bullets + last 4
  // characters, even with Bearer auth. It is already fetched by our saved,
  // exact transaction ID, which was bound to the full order ID at creation.
  // Webhook payloads must still contain the full, exact external order ID.
  const externalOrderMatches = data.external_order_id === order.orderId || (
    source === "STATUS_API" && payment.externalOrderId === order.orderId &&
    data.external_order_id === `••••${order.orderId.slice(-4)}`
  );
  if (!externalOrderMatches || data.transaction_id !== payment.providerOrderId ||
      data.total_amount !== payment.totalAmount ||
      (data.base_amount !== undefined && data.base_amount !== order.amount)) {
    await logAudit("QRISGATE_PAYMENT_MISMATCH", "qrisgate", `order:${order.orderId}`, {
      source, expectedOrderId: order.orderId, receivedOrderId: data.external_order_id,
      expectedTransactionId: payment.providerOrderId, receivedTransactionId: data.transaction_id,
      expectedTotal: payment.totalAmount, receivedTotal: data.total_amount,
    });
    if (order.status === "PAYMENT_PENDING") await setOrderStatus(order.orderId, "MANUAL_REVIEW");
    return;
  }
  const now = Date.now();
  const paymentPath = `payments/${payment.paymentId}`;
  if (["PAID", "FULFILLING", "COMPLETED"].includes(order.status)) return;
  if (data.status === "PAID") {
    if (!data.paid_at || !Number.isFinite(Date.parse(data.paid_at))) throw new Error("QRISGate PAID tanpa paid_at yang valid");
    const paidAt = Date.parse(data.paid_at);
    const updates: Record<string, unknown> = {
      [`${paymentPath}/status`]: "PAID", [`${paymentPath}/paidAt`]: paidAt,
      [`${paymentPath}/updatedAt`]: now, [`${paymentPath}/pollingStoppedAt`]: now,
      [`orders/${order.orderId}/paidAt`]: paidAt,
    };
    if (order.status === "PAYMENT_PENDING") {
      // Commit payment, order, indexes and fulfillment job atomically.
      updates[`orders/${order.orderId}/status`] = "PAID";
      updates[`orders/${order.orderId}/paidAt`] = paidAt;
      updates[`ordersByUser/${order.telegramUserId}/${order.orderId}/status`] = "PAID";
      updates[`ordersByStatus/PAYMENT_PENDING/${order.orderId}`] = null;
      updates[`ordersByStatus/PAID/${order.orderId}`] = true;
      updates[`qrisgateFulfillmentJobs/${order.orderId}`] = { orderId: order.orderId, createdAt: now };
    } else {
      // Late payment may reference inventory already allocated to another buyer.
      if (["PAYMENT_EXPIRED", "CANCELLED"].includes(order.status)) {
        updates[`orders/${order.orderId}/status`] = "MANUAL_REVIEW";
        updates[`orders/${order.orderId}/paidAt`] = paidAt;
        updates[`ordersByUser/${order.telegramUserId}/${order.orderId}/status`] = "MANUAL_REVIEW";
        updates[`ordersByStatus/${order.status}/${order.orderId}`] = null;
        updates[`ordersByStatus/MANUAL_REVIEW/${order.orderId}`] = true;
      }
      await logAudit("QRISGATE_LATE_PAYMENT_REVIEW", "qrisgate", `order:${order.orderId}`);
    }
    await updatePaths(updates);
  } else if (data.status === "EXPIRED" || data.status === "CANCELLED") {
    if (order.status !== "PAYMENT_PENDING") return;
    await setOrderStatus(order.orderId, data.status === "EXPIRED" ? "PAYMENT_EXPIRED" : "CANCELLED");
    await updatePaths({
      [`${paymentPath}/status`]: data.status, [`${paymentPath}/updatedAt`]: now,
      [`${paymentPath}/pollingStoppedAt`]: now,
    });
  }
}

async function processInboxKey(key: string, preloadedEntry?: InboxEntry): Promise<boolean> {
  const entry = preloadedEntry || await getData<InboxEntry>(`qrisgateInbox/${key}`);
  if (!entry || entry.processedAt) return false;
  let processed = false;
  await withPaymentLock(entry.payload.external_order_id, async () => {
    const latest = await getData<InboxEntry>(`qrisgateInbox/${key}`);
    if (!latest || latest.processedAt) return;
    const order = await getOrderById(latest.payload.external_order_id);
    const payment = order ? await getPaymentByOrderId(order.orderId) : null;
    if (!order || !payment) throw new Error("QRISGate order/payment belum tersedia");
    if (payment.provider !== "QRISGATE") throw new Error("Provider pesanan berbeda");
    await applyStatus(order, payment, {
      ...latest.payload,
      status: latest.payload.event === "payment.paid" ? "PAID" : latest.payload.event === "payment.expired" ? "EXPIRED" : "CANCELLED",
    });
    await updatePaths({ [`qrisgateInbox/${key}/processedAt`]: Date.now() });
    processed = true;
  });
  return processed;
}

export async function processQrisgateInbox(): Promise<number> {
  const inbox = await getUnprocessedEvents<InboxEntry>();
  let count = 0;
  for (const [key, entry] of Object.entries(inbox)) {
    if (entry.processedAt) continue;
    try {
      if (await processInboxKey(key, entry)) count++;
    } catch (error) {
      if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) console.error("[QRISGATE_INBOX_RETRY]", key, error);
    }
  }
  return count;
}

export async function syncQrisgateOrder(orderId: string): Promise<QrisgateTransaction> {
  return withPaymentLock(orderId, async () => {
    const order = await getOrderById(orderId);
    const payment = await getPaymentByOrderId(orderId);
    if (!order || !payment || payment.provider !== "QRISGATE") throw new Error("Pembayaran QRISGate tidak ditemukan");
    const data = await qrisgate.getPaymentStatus(payment.providerOrderId);
    await applyStatus(order, payment, data, "STATUS_API");
    return data;
  });
}

export async function processQrisgateFulfillmentForOrder(orderId: string): Promise<boolean> {
  let processed = false;
  await withPaymentLock(orderId, async () => {
    const order = await getOrderById(orderId);
    if (!order) return;
    if (order.status === "COMPLETED") {
      await updatePaths({ [`qrisgateFulfillmentJobs/${orderId}`]: null });
      return;
    }
    if (!["PAID", "FULFILLING"].includes(order.status)) return;
    const { executeFulfillment } = await import("./fulfillmentService");
    const result: FulfillmentRecord = await executeFulfillment(orderId);
    if (["SENT", "FAILED", "MANUAL_REVIEW"].includes(result.status)) {
      await updatePaths({ [`qrisgateFulfillmentJobs/${orderId}`]: null });
    }
    processed = true;
  });
  return processed;
}

export async function processQrisgateEventNow(eventId: string, orderId: string): Promise<void> {
  const key = createHash("sha256").update(eventId).digest("hex");
  await processInboxKey(key);
  await processQrisgateFulfillmentForOrder(orderId);
}

export async function processQrisgateFulfillments(): Promise<number> {
  const jobs = await getData<Record<string, FulfillmentJob>>("qrisgateFulfillmentJobs") || {};
  let count = 0;
  for (const orderId of Object.keys(jobs)) {
    try {
      if (await processQrisgateFulfillmentForOrder(orderId)) count++;
    } catch (error) {
      if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) console.error("[QRISGATE_FULFILLMENT_RETRY]", orderId, error);
    }
  }
  return count;
}
