import QRCode from "qrcode";
import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { defaultPaymentProvider } from "@/lib/payment/midtrans";
import { getOrderById } from "./orderService";
import type { PaymentRecord } from "@/types/database";

export interface InitiatePaymentResult {
  payment: PaymentRecord;
  qrCodeBuffer: Buffer;
  qrisUrl: string | null;
  simulatorUrl: string;
}

/**
 * Creates dynamic QRIS payment record and renders QR PNG buffer for Telegram.
 */
export async function initiatePaymentForOrder(
  orderId: string
): Promise<InitiatePaymentResult> {
  const order = await getOrderById(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} tidak ditemukan`);
  }

  const paymentId = `pay_${orderId}`;
  const now = Date.now();

  const qrisResult = await defaultPaymentProvider.createQrisPayment({
    orderId: order.orderId,
    amount: order.amount,
  });

  const paymentRecord: PaymentRecord = {
    paymentId,
    orderId: order.orderId,
    provider: "MIDTRANS",
    providerOrderId: qrisResult.providerOrderId,
    amount: order.amount,
    status: "PENDING",
    qrisPayload: qrisResult.qrisPayload,
    qrisUrl: qrisResult.qrisUrl,
    expiresAt: qrisResult.expiresAt,
    rawResponse: qrisResult.raw,
    createdAt: now,
    updatedAt: now,
  };

  await updatePaths({
    [`payments/${paymentId}`]: paymentRecord,
    [`orders/${orderId}/paymentId`]: paymentId,
  });

  await logAudit("PAYMENT_INITIATE", `user:${order.telegramUserId}`, `order:${orderId}`, {
    paymentId,
    amount: order.amount,
  });

  // Generate QR Code image buffer
  const qrBuffer = await QRCode.toBuffer(qrisResult.qrisPayload, {
    errorCorrectionLevel: "M",
    margin: 2,
    scale: 8,
  });

  const simulatorUrl = `https://simulator.sandbox.midtrans.com/qris/index?order_id=${order.orderId}`;

  return {
    payment: paymentRecord,
    qrCodeBuffer: qrBuffer,
    qrisUrl: qrisResult.qrisUrl || null,
    simulatorUrl,
  };
}

export async function getPaymentByOrderId(
  orderId: string
): Promise<PaymentRecord | null> {
  const order = await getOrderById(orderId);
  if (!order || !order.paymentId) return null;
  return getData<PaymentRecord>(`payments/${order.paymentId}`);
}
