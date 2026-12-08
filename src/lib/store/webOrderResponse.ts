import type { NextRequest } from "next/server";
import { getData } from "@/lib/firebase/rtdb";
import { getOrderById } from "@/lib/services/orderService";
import { getPaymentByOrderId } from "@/lib/services/paymentService";
import {
  WEB_ORDER_ID_REGEX,
  extractWebOrderToken,
  verifyWebOrderToken,
} from "./webOrderAuth";
import type {
  FulfillmentRecord,
  Order,
  OrderStatus,
  PaymentRecord,
  ProductType,
} from "@/types/database";

export interface PublicWebOrderData {
  orderId: string;
  productId: string;
  productName: string;
  productType: ProductType;
  quantity: number;
  amount: number;
  totalAmount: number;
  uniqueCode: number;
  status: OrderStatus;
  customerContact: string | null;
  customerEmail: string | null;
  createdAt: number;
  expiresAt: number;
  paidAt: number | null;
  completedAt: number | null;
  checkoutUrl: string | null;
  qrImageBase64: string | null;
  qrString: string | null;
  deliveredPayload: string | null;
  claimUrl: string | null;
}

function normalizeQrDataUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:image/")) return trimmed;
  return `data:image/png;base64,${trimmed}`;
}

export function buildWebOrderResponse(
  order: Order,
  payment: PaymentRecord | null,
  fulfillment: FulfillmentRecord | null,
  qrImageBase64: string | null
): PublicWebOrderData {
  const isPending = order.status === "PAYMENT_PENDING";
  const isFulfilled =
    order.status === "COMPLETED" &&
    fulfillment?.status === "SENT" &&
    Boolean(fulfillment.deliveredPayload);

  const totalAmount = payment?.totalAmount ?? order.totalAmount ?? order.amount;
  const uniqueCode = payment?.uniqueCode ?? Math.max(0, totalAmount - order.amount);

  return {
    orderId: order.orderId,
    productId: order.productId,
    productName: order.productNameSnapshot,
    productType: order.productTypeSnapshot,
    quantity: order.quantity ?? 1,
    amount: order.amount,
    totalAmount,
    uniqueCode,
    status: order.status,
    customerContact: order.customerContact || null,
    customerEmail: order.customerEmail || null,
    createdAt: order.createdAt,
    expiresAt: payment?.expiresAt ?? order.expiresAt,
    paidAt: order.paidAt || null,
    completedAt: order.completedAt || null,
    checkoutUrl: isPending ? payment?.checkoutUrl || null : null,
    qrImageBase64: isPending ? normalizeQrDataUrl(qrImageBase64) : null,
    qrString: isPending ? payment?.qrisPayload || null : null,
    deliveredPayload: isFulfilled ? fulfillment!.deliveredPayload! : null,
    claimUrl: isFulfilled ? fulfillment?.claimUrl || null : null,
  };
}

/**
 * Validates orderId format, source === "WEB", and constant-time webAccessTokenHash.
 */
export async function loadAuthorizedWebOrder(
  request: NextRequest,
  orderId: string
): Promise<Order | null> {
  if (!WEB_ORDER_ID_REGEX.test(orderId)) return null;
  const order = await getOrderById(orderId);
  if (!order || order.source !== "WEB") return null;
  const token = extractWebOrderToken(request);
  if (!verifyWebOrderToken(token, order.webAccessTokenHash)) return null;
  return order;
}

/**
 * Fetches latest order, payment, fulfillment, and pending QR image for API response.
 */
export async function fetchPublicWebOrderSnapshot(
  orderId: string
): Promise<PublicWebOrderData | null> {
  const order = await getOrderById(orderId);
  if (!order || order.source !== "WEB") return null;

  const [payment, fulfillment] = await Promise.all([
    getPaymentByOrderId(orderId),
    getData<FulfillmentRecord>(`fulfillments/${orderId}`),
  ]);

  const qrImageBase64 =
    order.status === "PAYMENT_PENDING" && payment?.paymentId
      ? await getData<string>(`paymentMedia/${payment.paymentId}/qrImageBase64`)
      : null;

  return buildWebOrderResponse(order, payment, fulfillment, qrImageBase64);
}
