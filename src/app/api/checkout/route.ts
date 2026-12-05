import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData } from "@/lib/firebase/rtdb";
import { checkoutForTelegramUser } from "@/lib/services/paymentService";
import { QrisgateError } from "@/lib/payment/qrisgate";
import type { TelegramUser } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkoutInput = z.object({
  telegramUserId: z.string().regex(/^\d+$/),
  // Existing fulfillment model is one product per order, with multiple units.
  items: z.array(z.object({
    productId: z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/),
    quantity: z.number().int().min(1).max(100),
  }).strict()).length(1),
}).strict();

/** Admin-assisted checkout. Native Telegram buyers call the same service via
 * their authenticated Telegram update; arbitrary browser chat IDs aren't trusted.
 */
export async function POST(request: NextRequest) {
  if (!await getVerifiedAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const input = checkoutInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Item/jumlah pesanan tidak valid" }, { status: 400 });
  try {
    const customer = await getData<TelegramUser>(`users/${input.data.telegramUserId}`);
    if (!customer) return NextResponse.json({ error: "Pembeli harus memulai chat bot dahulu" }, { status: 400 });
    const item = input.data.items[0];
    const result = await checkoutForTelegramUser(input.data.telegramUserId, item.productId, item.quantity);
    return NextResponse.json({ data: {
      external_order_id: result.order.orderId,
      transaction_id: result.payment.providerOrderId,
      checkout_url: result.checkoutUrl,
      total_amount: result.payment.totalAmount,
      unique_code: result.payment.uniqueCode,
      expires_at: new Date(result.payment.expiresAt).toISOString(),
    } }, { status: 201 });
  } catch (error) {
    if (error instanceof QrisgateError) return NextResponse.json({ error: error.message }, { status: error.status >= 400 && error.status < 500 ? error.status : 502 });
    if (error instanceof Error && ["STOK_HABIS", "Produk tidak tersedia"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Checkout belum dapat diselesaikan. Periksa pesanan yang sudah dibuat sebelum mencoba lagi." }, { status: 503 });
  }
}
