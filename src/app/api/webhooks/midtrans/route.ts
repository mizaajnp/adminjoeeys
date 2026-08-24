import { NextRequest, NextResponse } from "next/server";
import { defaultPaymentProvider } from "@/lib/payment/midtrans";
import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { executeFulfillment } from "@/lib/services/fulfillmentService";
import type { PaymentEvent, PaymentRecord } from "@/types/database";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const verifiedEvent = await defaultPaymentProvider.verifyWebhook({ body });
    const { orderId, status, grossAmount } = verifiedEvent;

    const order = await getOrderById(orderId);
    if (!order) {
      console.warn(`[MIDTRANS_WEBHOOK] Order ${orderId} not found in database`);
      return NextResponse.json({ message: "Order not found" }, { status: 200 });
    }

    // 1. Idempotency Check: event key
    const eventId = `evt_${orderId}_${status}_${body.transaction_id || Date.now()}`;
    const existingEvent = await getData<PaymentEvent>(`paymentEvents/${eventId}`);

    if (existingEvent) {
      return NextResponse.json(
        { message: "Duplicate payment event already handled" },
        { status: 200 }
      );
    }

    const now = Date.now();
    const eventRecord: PaymentEvent = {
      id: eventId,
      paymentId: order.paymentId || `pay_${orderId}`,
      orderId,
      provider: "MIDTRANS",
      eventType: status,
      rawPayload: body,
      receivedAt: now,
    };

    const updates: Record<string, unknown> = {
      [`paymentEvents/${eventId}`]: eventRecord,
    };

    if (order.paymentId) {
      updates[`payments/${order.paymentId}/status`] = status;
      updates[`payments/${order.paymentId}/updatedAt`] = now;
    }

    await updatePaths(updates);

    await logAudit("WEBHOOK_PAYMENT_EVENT", "midtrans", `order:${orderId}`, {
      status,
      grossAmount,
      eventId,
    });

    // 2. Handle Payment Success (SETTLEMENT)
    if (status === "SETTLEMENT") {
      // Amount verification: must match order amount
      if (grossAmount !== order.amount) {
        console.error(
          `[AMOUNT_MISMATCH] Order ${orderId}: Expected ${order.amount}, got ${grossAmount}`
        );
        await setOrderStatus(orderId, "MANUAL_REVIEW");
        return NextResponse.json(
          { error: "Amount mismatch, flagged for manual review" },
          { status: 200 }
        );
      }

      if (order.status === "PAYMENT_PENDING") {
        await setOrderStatus(orderId, "PAID", { paidAt: now });
      }

      // Execute automated fulfillment
      await executeFulfillment(orderId);
    } else if (
      status === "EXPIRED" ||
      status === "CANCELLED" ||
      status === "DENIED" ||
      status === "FAILED"
    ) {
      if (order.status === "PAYMENT_PENDING") {
        const targetStatus =
          status === "EXPIRED" ? "PAYMENT_EXPIRED" : "CANCELLED";
        await setOrderStatus(orderId, targetStatus);
      }
    }

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("[MIDTRANS_WEBHOOK_ERROR]", error);
    return NextResponse.json(
      { error: "Webhook processing error" },
      { status: 400 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: "active",
    service: "midtrans-payment-webhook",
  });
}
