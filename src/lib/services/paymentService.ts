import { randomBytes } from "crypto";
import { getData, updatePaths, runTransaction, logAudit } from "@/lib/firebase/rtdb";
import { qrisgate, QrisgateError, type QrisgateMethod } from "@/lib/payment/qrisgate";
import { isCanvaInviteProduct } from "@/lib/store/canvaInvite";
import { generateWebOrderToken } from "@/lib/store/webOrderAuth";
import { createOrder, getOrderById, setOrderStatus } from "./orderService";
import type { Order, PaymentRecord, Product, TelegramUser } from "@/types/database";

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

function getCheckoutReturnUrl(): string | undefined {
  const username = process.env.BOT_USERNAME?.trim().replace(/^@/, "");
  if (username && /^[a-z0-9_]+$/i.test(username)) {
    return `https://t.me/${username}`;
  }

  const appUrl = process.env.APP_URL?.trim();
  if (!appUrl || !URL.canParse(appUrl)) return;

  const url = new URL(appUrl);
  if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
    return `${url.origin}/`;
  }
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

/** Server-only web checkout: validates product, generates web order token, and initiates QRIS payment. */
export async function checkoutForWeb(input: {
  productId: string;
  quantity?: number;
  customerContact?: string | null;
  customerEmail?: string | null;
  returnUrlBase?: string | null;
}): Promise<InitiatePaymentResult & { order: Order; accessToken: string }> {
  const product = await getData<Product>(`products/${input.productId}`);
  if (!product || !product.active) {
    throw new Error("Produk tidak tersedia");
  }
  if (product.type === "TELEGRAM_FILE") {
    throw new Error("Produk file Telegram hanya tersedia melalui bot Telegram");
  }

  const normalizedEmail = input.customerEmail?.trim().toLowerCase() || null;
  if (isCanvaInviteProduct(product) && !normalizedEmail) {
    throw new Error("Email akun Canva wajib diisi untuk produk ini");
  }

  const { token: accessToken, tokenHash } = generateWebOrderToken();
  const sanitizedContact = input.customerContact?.trim().slice(0, 100) || normalizedEmail || null;
  const buyerKey = `web_${randomBytes(6).toString("hex")}`;

  const order = await createOrder(buyerKey, input.productId, input.quantity ?? 1, {
    source: "WEB",
    customerContact: sanitizedContact,
    customerEmail: normalizedEmail,
    webAccessTokenHash: tokenHash,
  });

  try {
    order.paymentMethod = "QRIS";
    await updatePaths({ [`orders/${order.orderId}/paymentMethod`]: "QRIS" });

    let returnUrl: string | undefined;
    const rawBase = input.returnUrlBase?.trim();
    if (rawBase && URL.canParse(rawBase)) {
      const parsedUrl = new URL(rawBase);
      if (
        (parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:") &&
        !parsedUrl.username &&
        !parsedUrl.password
      ) {
        // Never include the access token: this URL is stored by the payment
        // provider. The buyer's browser recovers the token from localStorage.
        returnUrl = `${parsedUrl.origin}/order/${order.orderId}`;
      }
    }

    const paymentResult = await initiatePaymentForOrder(order.orderId, {
      paymentMethod: "QRIS",
      returnUrl,
    });
    return { order, ...paymentResult, accessToken };
  } catch (error) {
    if (error instanceof QrisgateError && [400, 402].includes(error.status)) {
      await setOrderStatus(order.orderId, "CANCELLED");
    }
    throw error;
  }
}

export async function initiatePaymentForOrder(
  orderId: string,
  options: { paymentMethod?: QrisgateMethod; bankCode?: string; returnUrl?: string } = {}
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
    const customer =
      order.source === "WEB"
        ? null
        : await getData<TelegramUser>(`users/${order.telegramUserId}`);
    const customerName =
      order.source === "WEB"
        ? order.customerEmail || order.customerContact?.trim() || "Pembeli Web"
        : customer?.firstName || customer?.username || `Pembeli ${order.telegramUserId}`;
    const paymentMethod = options.paymentMethod || order.paymentMethod || "ANY";
    const result = await qrisgate.createPayment({
      orderId, amount: order.amount,
      customerName,
      returnUrl: options.returnUrl || getCheckoutReturnUrl(), paymentMethod, bankCode: options.bankCode,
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
