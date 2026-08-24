import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { defaultPaymentProvider } from "@/lib/payment/midtrans";
import { getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { executeFulfillment } from "@/lib/services/fulfillmentService";

export interface ReconcileResult {
  processedCount: number;
  expiredCount: number;
  settledCount: number;
  timestamp: number;
}

/**
 * Checks all PAYMENT_PENDING orders.
 * If order has expired (now > expiresAt):
 * - Checks with Midtrans.
 * - If paid, marks PAID & fulfills.
 * - If unpaid, marks PAYMENT_EXPIRED and releases reserved stock back to AVAILABLE.
 */
export async function reconcilePendingOrders(): Promise<ReconcileResult> {
  const pendingOrdersIndex =
    (await getData<Record<string, boolean>>("ordersByStatus/PAYMENT_PENDING")) || {};

  const orderIds = Object.keys(pendingOrdersIndex);
  const now = Date.now();

  let processedCount = 0;
  let expiredCount = 0;
  let settledCount = 0;

  for (const orderId of orderIds) {
    try {
      const order = await getOrderById(orderId);
      if (!order || order.status !== "PAYMENT_PENDING") continue;

      processedCount++;

      // Check if order has passed expiration time (default 15 minutes)
      if (order.expiresAt && order.expiresAt < now) {
        try {
          // Verify with Midtrans payment status
          const providerStatus = await defaultPaymentProvider.getPaymentStatus(orderId);

          if (providerStatus.status === "SETTLEMENT") {
            // Payment actually succeeded before or during expiry
            await setOrderStatus(orderId, "PAID", { paidAt: now });
            if (order.paymentId) {
              await updatePaths({
                [`payments/${order.paymentId}/status`]: "SETTLEMENT",
                [`payments/${order.paymentId}/updatedAt`]: now,
              });
            }
            await executeFulfillment(orderId);
            settledCount++;
          } else {
            // Mark expired & release stock reservation back to AVAILABLE
            await setOrderStatus(orderId, "PAYMENT_EXPIRED");
            if (order.paymentId) {
              await updatePaths({
                [`payments/${order.paymentId}/status`]: "EXPIRED",
                [`payments/${order.paymentId}/updatedAt`]: now,
              });
            }
            expiredCount++;
          }
        } catch {
          // If Midtrans cannot find the transaction or returns 404/402, mark expired directly
          await setOrderStatus(orderId, "PAYMENT_EXPIRED");
          if (order.paymentId) {
            await updatePaths({
              [`payments/${order.paymentId}/status`]: "EXPIRED",
              [`payments/${order.paymentId}/updatedAt`]: now,
            });
          }
          expiredCount++;
        }
      }
    } catch (orderErr) {
      console.error(`[RECONCILE_ORDER_ERROR] Error reconciling ${orderId}:`, orderErr);
    }
  }

  if (expiredCount > 0 || settledCount > 0) {
    await logAudit("RECONCILE_AUTO_EXPIRE", "system", "orders", {
      processedCount,
      expiredCount,
      settledCount,
      timestamp: now,
    });
  }

  return {
    processedCount,
    expiredCount,
    settledCount,
    timestamp: now,
  };
}
