import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { defaultPaymentProvider } from "@/lib/payment/midtrans";
import { executeFulfillment } from "@/lib/services/fulfillmentService";
import { updatePaths, logAudit } from "@/lib/firebase/rtdb";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    orderId: string;
  };
}

export async function POST(_request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const order = await getOrderById(params.orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    const providerStatus = await defaultPaymentProvider.getPaymentStatus(
      params.orderId
    );

    const now = Date.now();

    // If provider says SETTLEMENT and order is not yet paid
    if (
      providerStatus.status === "SETTLEMENT" &&
      (order.status === "PAYMENT_PENDING" || order.status === "MANUAL_REVIEW")
    ) {
      await setOrderStatus(order.orderId, "PAID", { paidAt: now });
      if (order.paymentId) {
        await updatePaths({
          [`payments/${order.paymentId}/status`]: "SETTLEMENT",
          [`payments/${order.paymentId}/updatedAt`]: now,
        });
      }

      await executeFulfillment(order.orderId);
    } else if (
      (providerStatus.status === "EXPIRED" ||
        providerStatus.status === "CANCELLED") &&
      order.status === "PAYMENT_PENDING"
    ) {
      const targetStatus =
        providerStatus.status === "EXPIRED" ? "PAYMENT_EXPIRED" : "CANCELLED";
      await setOrderStatus(order.orderId, targetStatus);
      if (order.paymentId) {
        await updatePaths({
          [`payments/${order.paymentId}/status`]: providerStatus.status,
          [`payments/${order.paymentId}/updatedAt`]: now,
        });
      }
    }

    await logAudit(
      "ADMIN_CHECK_PAYMENT_STATUS",
      `admin:${admin.email}`,
      `order:${params.orderId}`,
      { providerStatus }
    );

    return NextResponse.json({
      success: true,
      providerStatus,
    });
  } catch (error) {
    console.error("[ADMIN_CHECK_STATUS_ERROR]", error);
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal memeriksa status ke Midtrans" },
      { status: 500 }
    );
  }
}
