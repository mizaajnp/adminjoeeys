import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { setOrderStatus } from "@/lib/services/orderService";
import type { Order, PaymentRecord, FulfillmentRecord } from "@/types/database";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    orderId: string;
  };
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const order = await getData<Order>(`orders/${params.orderId}`);
    if (!order) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    const [payment, fulfillment] = await Promise.all([
      order.paymentId
        ? getData<PaymentRecord>(`payments/${order.paymentId}`)
        : null,
      getData<FulfillmentRecord>(`fulfillments/${params.orderId}`),
    ]);

    return NextResponse.json({
      order,
      payment,
      fulfillment,
    });
  } catch (error) {
    console.error("[ADMIN_ORDER_GET_DETAIL_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil detail pesanan" },
      { status: 500 }
    );
  }
}

/**
 * Admin action handler (e.g. Cancel Pending Order & Release Stock)
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action || "CANCEL";

    const order = await getData<Order>(`orders/${params.orderId}`);
    if (!order) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    if (action === "CANCEL") {
      if (order.status !== "PAYMENT_PENDING" && order.status !== "CREATED") {
        return NextResponse.json(
          { error: `Hanya pesanan berstatus PENDING yang dapat dibatalkan (Status saat ini: ${order.status})` },
          { status: 400 }
        );
      }
      const payment = order.paymentId ? await getData<PaymentRecord>(`payments/${order.paymentId}`) : null;
      if (payment?.provider === "QRISGATE") {
        return NextResponse.json({ error: "Tautan QRISGate masih dapat dibayar. Tunggu konfirmasi kedaluwarsa dari gateway." }, { status: 409 });
      }

      // setOrderStatus with CANCELLED automatically releases reserved stock to AVAILABLE
      const updatedOrder = await setOrderStatus(params.orderId, "CANCELLED");

      const now = Date.now();
      if (order.paymentId) {
        await updatePaths({
          [`payments/${order.paymentId}/status`]: "CANCELLED",
          [`payments/${order.paymentId}/updatedAt`]: now,
        });
      }

      await logAudit("ADMIN_CANCEL_ORDER", admin.email, `order:${params.orderId}`, {
        productId: order.productId,
        quantity: order.quantity || 1,
        stockIds: order.stockIds || (order.stockId ? [order.stockId] : []),
      });

      return NextResponse.json({
        success: true,
        message: "Pesanan berhasil dibatalkan dan stok produk telah dikembalikan ke status Tersedia (AVAILABLE).",
        order: updatedOrder,
      });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
  } catch (error: unknown) {
    console.error("[ADMIN_CANCEL_ORDER_ERROR]", error);
    const message = error instanceof Error ? error.message : "Gagal membatalkan pesanan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
