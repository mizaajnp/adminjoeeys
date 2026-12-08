import { NextRequest, NextResponse } from "next/server";
import { getOrderById } from "@/lib/services/orderService";
import { processQrisgateFulfillmentForOrder } from "@/lib/services/qrisgateService";
import {
  fetchPublicWebOrderSnapshot,
  loadAuthorizedWebOrder,
} from "@/lib/store/webOrderResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteParams {
  params: { orderId: string };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  let order = await loadAuthorizedWebOrder(request, params.orderId);
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  if (order.status === "PAID" || order.status === "FULFILLING") {
    try {
      await processQrisgateFulfillmentForOrder(order.orderId);
    } catch (error) {
      if (!(error instanceof Error && error.message === "PAYMENT_BUSY")) {
        console.error("[WEB_ORDER_GET_FULFILL_RETRY]", order.orderId, error);
      }
    }
    order = (await getOrderById(order.orderId)) || order;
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
