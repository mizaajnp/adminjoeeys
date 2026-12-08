import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

const rupiah = z.number().int().positive().safe();
export const QrisgateMethodSchema = z.enum(["QRIS", "BANK_TRANSFER", "ANY"]);
export type QrisgateMethod = z.infer<typeof QrisgateMethodSchema>;

export const QrisgateEventSchema = z.object({
  event: z.enum(["payment.paid", "payment.expired", "payment.cancelled"]),
  event_id: z.string().min(1).max(256).optional(),
  transaction_id: z.string().min(1).max(256),
  external_order_id: z.string().regex(/^TG-\d{8}-(?:[A-Z0-9]{6}|[A-F0-9]{32})$/),
  total_amount: rupiah,
  base_amount: rupiah.optional(),
  paid_at: z.string().datetime({ offset: true }).optional(),
}).passthrough().superRefine((event, ctx) => {
  if (event.event === "payment.paid" && !event.paid_at) {
    ctx.addIssue({ code: "custom", message: "paid_at wajib untuk payment.paid" });
  }
});
export type QrisgateEvent = z.infer<typeof QrisgateEventSchema>;

const transactionSchema = z.object({
  transaction_id: z.string().min(1),
  external_order_id: z.string().min(1),
  total_amount: rupiah,
  base_amount: rupiah.optional(),
  status: z.enum(["PENDING", "PAID", "EXPIRED", "CANCELLED"]),
  paid_at: z.string().datetime({ offset: true }).nullable().optional(),
}).passthrough();
export type QrisgateTransaction = z.infer<typeof transactionSchema>;

const checkoutSchema = transactionSchema.omit({ status: true }).extend({
  checkout_url: z.string().url(),
  unique_code: z.number().int().nonnegative().safe(),
  qr_string: z.string().nullable().optional(),
  qr_image_base64: z.string().nullable().optional(),
  payment_method: QrisgateMethodSchema.optional(),
  expires_at: z.string().datetime({ offset: true }),
});
export type QrisgateCheckout = z.infer<typeof checkoutSchema>;

export class QrisgateError extends Error {
  constructor(public readonly status: number, public readonly retryAfterMs = 0) {
    super(status === 402
      ? "Pembayaran sementara tidak tersedia. Saldo kredit merchant habis; hubungi admin."
      : status === 400
      ? "Data pembayaran ditolak QRISGate. Hubungi admin."
      : status === 429
      ? "Layanan pembayaran sedang sibuk. Silakan coba lagi beberapa saat."
      : "Tidak dapat menghubungi QRISGate. Silakan coba lagi.");
    this.name = "QrisgateError";
  }
}

/** Exact bytes, strict hex decoding, constant-time comparison, ±5 minute replay window. */
export function verifyQrisgateSignature(
  rawBody: Buffer,
  signature: string | null,
  timestamp: string | null,
  secret: string,
  now = Date.now()
): boolean {
  if (!secret || !timestamp || !/^\d{10,11}$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const hex = (signature || "").replace(/^sha256=/, "");
  if (!/^[a-fA-F0-9]{64}$/.test(hex)) return false;
  const supplied = Buffer.from(hex, "hex");
  // Current QRISGate docs bind the timestamp. Also accept the raw-body format
  // specified in the integration brief; neither format reparses/serializes JSON.
  const current = createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest();
  const rawOnly = createHmac("sha256", secret).update(rawBody).digest();
  const currentMatches = timingSafeEqual(current, supplied);
  const rawMatches = timingSafeEqual(rawOnly, supplied);
  return currentMatches || rawMatches;
}

export class QrisgatePaymentProvider {
  private config() {
    const apiKey = process.env.QRISGATE_API_KEY;
    const baseUrl = new URL(process.env.QRISGATE_BASE_URL || "https://qrisgate.web.id");
    if (!apiKey) throw new Error("QRISGATE_API_KEY belum dikonfigurasi");
    if (apiKey.startsWith("whsec_") || apiKey === process.env.QRISGATE_WEBHOOK_SECRET) {
      throw new Error("QRISGATE_API_KEY harus API key QRISGate, bukan webhook secret whsec_");
    }
    if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) {
      throw new Error("QRISGATE_BASE_URL harus HTTPS tanpa kredensial URL");
    }
    return { apiKey, baseUrl: baseUrl.origin };
  }

  private async request(path: string, body?: Record<string, unknown>): Promise<unknown> {
    const { apiKey, baseUrl } = this.config();
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 429) {
        const retryHeader = response.headers.get("retry-after");
        const headerDelay = retryHeader && /^\d+$/.test(retryHeader)
          ? Number(retryHeader) * 1000
          : Math.max(0, Date.parse(retryHeader || "") - Date.now()) || 0;
        const retryAfterMs = Math.max(headerDelay, 500 * 2 ** attempt);
        // Long Retry-After values are deferred to the durable worker/caller.
        if (attempt === 2 || retryAfterMs > 5_000) throw new QrisgateError(429, retryAfterMs);
        await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
        continue;
      }
      if (!response.ok) throw new QrisgateError(response.status);
      const payload = await response.json() as { success?: boolean; data?: unknown };
      if (payload.success === false || !payload.data) throw new QrisgateError(502);
      return payload.data;
    }
    throw new QrisgateError(429);
  }

  async createPayment(input: {
    orderId: string; amount: number; customerName: string; returnUrl?: string;
    paymentMethod?: QrisgateMethod; bankCode?: string; includeQrImage?: boolean;
  }): Promise<QrisgateCheckout> {
    rupiah.parse(input.amount);
    const data = checkoutSchema.parse(await this.request("/api/v1/transactions", {
      external_order_id: input.orderId,
      amount: input.amount,
      customer_name: input.customerName,
      ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
      payment_method: QrisgateMethodSchema.parse(input.paymentMethod || "ANY"),
      ...(input.includeQrImage ? { include_qr_image: true } : {}),
      ...(input.bankCode ? { bank_code: input.bankCode } : {}),
    }));
    if (data.external_order_id !== input.orderId ||
        (data.base_amount !== undefined && data.base_amount !== input.amount) ||
        data.total_amount !== input.amount + data.unique_code ||
        new URL(data.checkout_url).origin !== this.config().baseUrl ||
        Date.parse(data.expires_at) <= Date.now()) {
      throw new QrisgateError(502);
    }
    return data;
  }

  async getPaymentStatus(transactionId: string): Promise<QrisgateTransaction> {
    return transactionSchema.parse(await this.request(`/api/v1/transactions/${encodeURIComponent(transactionId)}`));
  }
}

export const qrisgate = new QrisgatePaymentProvider();
