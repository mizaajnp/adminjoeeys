import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getOrderById } from "@/lib/services/orderService";
import { logAudit } from "@/lib/firebase/rtdb";
import { getPaymentByOrderId } from "@/lib/services/paymentService";
import { syncQrisgateOrder } from "@/lib/services/qrisgateService";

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

    const payment = await getPaymentByOrderId(params.orderId);
    if (!payment || payment.provider !== "QRISGATE") {
      return NextResponse.json({ error: "Pembayaran QRISGate tidak ditemukan" }, { status: 404 });
    }
    const providerStatus = await syncQrisgateOrder(params.orderId);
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
      { error: "Gagal memeriksa status pembayaran" },
      { status: 500 }
    );
  }
}
