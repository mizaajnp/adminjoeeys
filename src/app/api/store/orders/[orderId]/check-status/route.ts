import { NextRequest, NextResponse } from "next/server";
import { runTransaction } from "@/lib/firebase/rtdb";
import { QrisgateError } from "@/lib/payment/qrisgate";
import { getOrderById } from "@/lib/services/orderService";
import { getPaymentByOrderId } from "@/lib/services/paymentService";
import {
  processQrisgateFulfillmentForOrder,
  syncQrisgateOrder,
} from "@/lib/services/qrisgateService";
import {
  fetchPublicWebOrderSnapshot,
  loadAuthorizedWebOrder,
} from "@/lib/store/webOrderResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MANUAL_CHECK_COOLDOWN_MS = 3_000;

interface RouteParams {
  params: { orderId: string };
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  let order = await loadAuthorizedWebOrder(request, params.orderId);
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  let warning: string | undefined;

  if (order.status === "PAYMENT_PENDING") {
    const payment = await getPaymentByOrderId(order.orderId);
    let shouldSync = true;

    if (payment?.paymentId) {
      const now = Date.now();
      const cooldown = await runTransaction<number>(
        `payments/${payment.paymentId}/lastManualCheckAt`,
        (current) => {
          if (current && now - current < MANUAL_CHECK_COOLDOWN_MS) return;
          return now;
        }
      );
      shouldSync = cooldown.committed;
    }

    if (shouldSync) {
      try {
        await syncQrisgateOrder(order.orderId);
      } catch (error) {
        if (error instanceof QrisgateError) {
          warning = error.message;
        } else if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) {
          warning = "Status pembayaran sedang disinkronkan. Coba lagi sebentar.";
        }
      }
      order = (await getOrderById(order.orderId)) || order;
    }
  }

  if (order.status === "PAID" || order.status === "FULFILLING") {
    try {
      await processQrisgateFulfillmentForOrder(order.orderId);
    } catch (error) {
      if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) {
        console.error("[WEB_ORDER_CHECK_FULFILL_RETRY]", order.orderId, error);
      }
    }
  }

  const snapshot = await fetchPublicWebOrderSnapshot(order.orderId);
  if (!snapshot) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  return NextResponse.json(
    { data: snapshot, ...(warning ? { warning } : {}) },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
