import { getData, updatePaths } from "@/lib/firebase/rtdb";
import { QrisgateError } from "@/lib/payment/qrisgate";
import { getOrderById, setOrderStatus } from "./orderService";
import { getPaymentByOrderId, initiatePaymentForOrder } from "./paymentService";
import { syncQrisgateOrder, processQrisgateInbox, processQrisgateFulfillments } from "./qrisgateService";

export interface ReconcileResult {
  processedCount: number;
  expiredCount: number;
  settledCount: number;
  timestamp: number;
}

/** Poll due transactions every 3 seconds, with one final check at the deadline.
 * Provider errors never mean "unpaid" and never release inventory.
 */
export async function reconcilePendingOrders(): Promise<ReconcileResult> {
  const index = await getData<Record<string, boolean>>("ordersByStatus/PAYMENT_PENDING") || {};
  const result = { processedCount: 0, expiredCount: 0, settledCount: 0, timestamp: Date.now() };
  for (const orderId of Object.keys(index)) {
    let payment = await getPaymentByOrderId(orderId);
    const now = Date.now();
    try {
      const order = await getOrderById(orderId);
      if (!order || order.status !== "PAYMENT_PENDING") continue;
      // Recover a POST that succeeded at QRISGate but timed out before DB save.
      if (!payment) {
        if (now >= order.expiresAt) {
          await setOrderStatus(orderId, "MANUAL_REVIEW");
          continue;
        }
        if (now - order.createdAt < 15_000) continue;
        payment = (await initiatePaymentForOrder(orderId)).payment;
      }
      if (payment.provider !== "QRISGATE" || payment.status !== "PENDING" ||
          payment.pollingStoppedAt || (payment.nextCheckAt || 0) > now) continue;
      result.processedCount++;
      const finalCheck = now >= (payment.pollUntil || payment.expiresAt);
      // Persist before the final GET: an outage still stops automatic polling.
      await updatePaths({
        [`payments/${payment.paymentId}/nextCheckAt`]: now + 3_000,
        ...(finalCheck ? { [`payments/${payment.paymentId}/pollingStoppedAt`]: now } : {}),
      });
      const status = await syncQrisgateOrder(orderId);
      if (status.status === "PAID") result.settledCount++;
      if (status.status === "EXPIRED" || status.status === "CANCELLED") result.expiredCount++;
      await updatePaths({ [`payments/${payment.paymentId}/checkFailures`]: 0 });
    } catch (error) {
      if (error instanceof Error && error.message === "PAYMENT_BUSY") continue;
      if (payment) {
        const failures = (payment.checkFailures || 0) + 1;
        const delay = Math.max(3_000 * 2 ** Math.min(failures, 6),
          error instanceof QrisgateError ? error.retryAfterMs : 0);
        await updatePaths({
          [`payments/${payment.paymentId}/checkFailures`]: failures,
          [`payments/${payment.paymentId}/nextCheckAt`]: Date.now() + delay,
        });
      }
      console.error("[QRISGATE_RECONCILE_RETRY]", orderId, error);
    }
  }
  return result;
}

export async function runPaymentWorkerTick(): Promise<ReconcileResult> {
  try {
    await processQrisgateInbox();
  } catch (error) {
    // A broken webhook inbox must not disable the independent polling fallback.
    console.error("[PAYMENT_INBOX_ERROR]", error);
  }
  const result = await reconcilePendingOrders();
  await processQrisgateFulfillments();
  return result;
}
