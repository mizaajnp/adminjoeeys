import { getData, updatePaths, runTransaction, logAudit } from "@/lib/firebase/rtdb";
import { qrisgate, QrisgateError, type QrisgateMethod } from "@/lib/payment/qrisgate";
import { createOrder, getOrderById, setOrderStatus } from "./orderService";
import type { Order, PaymentRecord, TelegramUser } from "@/types/database";

export interface InitiatePaymentResult {
  payment: PaymentRecord;
  checkoutUrl: string;
  qrImageBase64: string | null;
}

async function existingCheckout(payment: PaymentRecord): Promise<InitiatePaymentResult> {
  return {
    payment, checkoutUrl: payment.checkoutUrl!,
    qrImageBase64: await getData<string>(`paymentMedia/${payment.paymentId}/qrImageBase64`),
  };
}

/** Server-only checkout: price and quantity total are read/computed by createOrder. */
export async function checkoutForTelegramUser(
  telegramUserId: string, productId: string, quantity = 1,
  options: { paymentMethod?: QrisgateMethod } = {}
): Promise<InitiatePaymentResult & { order: Order }> {
  const order = await createOrder(telegramUserId, productId, quantity);
  try {
    if (options.paymentMethod) {
      order.paymentMethod = options.paymentMethod;
      await updatePaths({ [`orders/${order.orderId}/paymentMethod`]: options.paymentMethod });
    }
    return { order, ...await initiatePaymentForOrder(order.orderId) };
  } catch (error) {
    // Definite rejection: release inventory. Timeouts/5xx may have created a
    // transaction; the worker retries using the same idempotent external ID.
    if (error instanceof QrisgateError && [400, 402].includes(error.status)) {
      await setOrderStatus(order.orderId, "CANCELLED");
    }
    throw error;
  }
}

export async function initiatePaymentForOrder(
  orderId: string,
  options: { paymentMethod?: QrisgateMethod; bankCode?: string } = {}
): Promise<InitiatePaymentResult> {
  const order = await getOrderById(orderId);
  if (!order || order.status !== "PAYMENT_PENDING") throw new Error("Pesanan tidak tersedia untuk checkout");
  const existing = await getPaymentByOrderId(orderId);
  if (existing?.provider === "QRISGATE" && existing.checkoutUrl) {
    return existingCheckout(existing);
  }
  if (existing) throw new Error("Pesanan memakai provider pembayaran lain");
  const now = Date.now();
  const lock = await runTransaction<number>(`paymentCreationLocks/${orderId}`, (current) => {
    if (current && current > now) return;
    return now + 60_000;
  });
  if (!lock.committed) throw new Error("Checkout pesanan sedang diproses");
  try {
    const saved = await getPaymentByOrderId(orderId);
    if (saved?.checkoutUrl) return existingCheckout(saved);
    const customer = await getData<TelegramUser>(`users/${order.telegramUserId}`);
    const username = process.env.BOT_USERNAME;
    const returnUrl = username
      ? `https://t.me/${username.replace(/^@/, "")}`
      : new URL("/", process.env.APP_URL).toString();
    const paymentMethod = options.paymentMethod || order.paymentMethod || "ANY";
    const result = await qrisgate.createPayment({
      orderId, amount: order.amount,
      customerName: customer?.firstName || customer?.username || `Pembeli ${order.telegramUserId}`,
      returnUrl, paymentMethod, bankCode: options.bankCode,
      includeQrImage: paymentMethod === "QRIS",
    });
    const paymentId = `pay_${orderId}`;
    const expiresAt = Date.parse(result.expires_at);
    const savedAt = Date.now();
    const payment: PaymentRecord = {
      paymentId, orderId, externalOrderId: orderId, provider: "QRISGATE",
      providerOrderId: result.transaction_id, amount: order.amount,
      totalAmount: result.total_amount, uniqueCode: result.unique_code,
      checkoutUrl: result.checkout_url, qrisPayload: result.qr_string || null,
      paymentMethod: result.payment_method || paymentMethod,
      status: "PENDING", expiresAt, paidAt: null,
      nextCheckAt: savedAt + 3_000, pollUntil: Math.min(expiresAt, savedAt + 15 * 60_000),
      pollingStoppedAt: null, createdAt: savedAt, updatedAt: savedAt,
    };
    await updatePaths({
      [`payments/${paymentId}`]: payment,
      [`orders/${orderId}/paymentId`]: paymentId,
      [`orders/${orderId}/totalAmount`]: result.total_amount,
      [`orders/${orderId}/expiresAt`]: expiresAt,
      // Keep the PNG outside the hot payment record read on every polling tick.
      ...(result.qr_image_base64 ? {
        [`paymentMedia/${paymentId}`]: { qrImageBase64: result.qr_image_base64, expiresAt },
      } : {}),
    });
    await logAudit("PAYMENT_INITIATE", `user:${order.telegramUserId}`, `order:${orderId}`, {
      paymentId, transactionId: result.transaction_id, totalAmount: result.total_amount,
    });
    return { payment, checkoutUrl: result.checkout_url, qrImageBase64: result.qr_image_base64 || null };
  } finally {
    await updatePaths({ [`paymentCreationLocks/${orderId}`]: null });
  }
}

export async function getPaymentByOrderId(orderId: string): Promise<PaymentRecord | null> {
  const order = await getOrderById(orderId);
  if (!order?.paymentId) return null;
  return getData<PaymentRecord>(`payments/${order.paymentId}`);
}
