import { NextRequest, NextResponse } from "next/server";
import { getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { getPaymentByOrderId } from "@/lib/services/paymentService";
import {
  processQrisgateFulfillmentForOrder,
  syncQrisgateOrder,
  withPaymentLock,
} from "@/lib/services/qrisgateService";
import {
  fetchPublicWebOrderSnapshot,
  loadAuthorizedWebOrder,
} from "@/lib/store/webOrderResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteParams {
  params: { orderId: string };
}

/**
 * Buyer-initiated cancel.
 *
 * A QRISGate QR cannot be revoked once issued: the buyer may still have it on
 * screen or saved as an image. Cancelling locally would release (and possibly
 * resell) the stock while the QR stays payable, producing a paid order with no
 * product. Therefore, exactly like the admin cancel route, an order with an
 * issued QRISGate payment is never cancelled here; it expires through the
 * gateway and stock is released by the reconciliation worker.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  let order = await loadAuthorizedWebOrder(request, params.orderId);
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  if (order.status !== "PAYMENT_PENDING") {
    return NextResponse.json(
      { error: "Hanya pesanan yang belum dibayar yang dapat dibatalkan" },
      { status: 400 }
    );
  }

  // Check the gateway first in case the buyer has already paid.
  try {
    await syncQrisgateOrder(order.orderId);
  } catch (error) {
    if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) {
      console.error("[WEB_ORDER_CANCEL_SYNC_CHECK]", order.orderId, error);
    }
  }

  order = (await getOrderById(order.orderId)) || order;

  if (order.status === "PAID" || order.status === "FULFILLING") {
    try {
      await processQrisgateFulfillmentForOrder(order.orderId);
    } catch (error) {
      if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) {
        console.error("[WEB_ORDER_CANCEL_FULFILL_RETRY]", order.orderId, error);
      }
    }
  } else if (order.status === "PAYMENT_PENDING") {
    const payment = await getPaymentByOrderId(order.orderId);
    if (payment?.provider === "QRISGATE") {
      const expiry = new Date(payment.expiresAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      });
      return NextResponse.json(
        {
          error: `Tagihan QRIS sudah diterbitkan dan tidak dapat ditarik. Jika tidak dibayar, pesanan otomatis kedaluwarsa pukul ${expiry} WIB dan stok dilepas otomatis.`,
        },
        { status: 409 }
      );
    }

    // No QR was ever issued (gateway creation failed), so cancelling is safe.
    try {
      await withPaymentLock(order.orderId, async () => {
        const latestOrder = await getOrderById(order.orderId);
        if (!latestOrder || latestOrder.status !== "PAYMENT_PENDING") return;
        if (await getPaymentByOrderId(order.orderId)) return;
        await setOrderStatus(order.orderId, "CANCELLED");
      });
    } catch (error) {
      if (error instanceof Error && error.message === "PAYMENT_BUSY") {
        return NextResponse.json(
          { error: "Pesanan sedang diproses sistem. Coba beberapa detik lagi." },
          { status: 409 }
        );
      }
      throw error;
    }
  }

  const snapshot = await fetchPublicWebOrderSnapshot(order.orderId);
  if (!snapshot) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  return NextResponse.json(
    { data: snapshot },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
