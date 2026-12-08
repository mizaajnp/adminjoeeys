import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QrisgateError } from "@/lib/payment/qrisgate";
import { checkoutForWeb } from "@/lib/services/paymentService";
import { getPublicAppOrigin } from "@/lib/store/canvaInvite";
import { checkWebCheckoutRateLimit, getClientIpKey } from "@/lib/store/webOrderAuth";
import { buildWebOrderResponse } from "@/lib/store/webOrderResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const webCheckoutInput = z
  .object({
    productId: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-zA-Z0-9_-]+$/),
    quantity: z.number().int().min(1).max(20).optional().default(1),
    customerContact: z.string().trim().max(100).nullable().optional(),
    customerEmail: z
      .string()
      .trim()
      .toLowerCase()
      .email("Format email tidak valid")
      .max(150)
      .nullable()
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  const parsed = webCheckoutInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pesanan tidak valid. Periksa produk dan jumlah unit." },
      { status: 400 }
    );
  }

  const rateLimit = await checkWebCheckoutRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "Terlalu banyak permintaan checkout dalam waktu singkat. Selesaikan pesanan sebelumnya atau tunggu beberapa menit.",
      },
      {
        status: 429,
        headers: rateLimit.retryAfterSec
          ? { "Retry-After": String(rateLimit.retryAfterSec) }
          : undefined,
      }
    );
  }

  try {
    const returnUrlBase =
      getPublicAppOrigin() ||
      (process.env.NODE_ENV !== "production" ? request.nextUrl.origin : null);
    const emailCheck = z.string().trim().toLowerCase().email();
    const parsedContactEmail = parsed.data.customerContact
      ? emailCheck.safeParse(parsed.data.customerContact)
      : null;
    const inferredEmail =
      parsed.data.customerEmail ??
      (parsedContactEmail?.success ? parsedContactEmail.data : null);

    const result = await checkoutForWeb({
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
      customerContact: parsed.data.customerContact ?? null,
      customerEmail: inferredEmail,
      returnUrlBase,
    });

    const publicOrder = buildWebOrderResponse(
      result.order,
      result.payment,
      null,
      result.qrImageBase64
    );

    return NextResponse.json(
      {
        data: {
          ...publicOrder,
          accessToken: result.accessToken,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof QrisgateError) {
      const status = [400, 402, 429].includes(error.status) ? error.status : 502;
      return NextResponse.json({ error: error.message }, { status });
    }
    if (error instanceof Error) {
      if (error.message === "STOK_HABIS") {
        return NextResponse.json(
          { error: "Stok produk tidak mencukupi atau sedang habis." },
          { status: 409 }
        );
      }
      if (
        error.message === "Produk tidak tersedia" ||
        error.message === "Produk file Telegram hanya tersedia melalui bot Telegram" ||
        error.message === "Email akun Canva wajib diisi untuk produk ini"
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }
    console.error("[WEB_CHECKOUT_ERROR]", error);
    return NextResponse.json(
      { error: "Checkout web belum dapat diproses saat ini. Silakan coba lagi nanti." },
      { status: 503 }
    );
  }
}
