import { NextRequest, NextResponse } from "next/server";
import { QrisgateEventSchema, verifyQrisgateSignature } from "@/lib/payment/qrisgate";
import { enqueueQrisgateEvent, processQrisgateEventNow } from "@/lib/services/qrisgateService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.QRISGATE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook belum dikonfigurasi" }, { status: 503 });
  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.length > 64 * 1024) return NextResponse.json({ error: "Payload terlalu besar" }, { status: 413 });
  if (!verifyQrisgateSignature(rawBody, request.headers.get("x-qrisgate-signature"),
      request.headers.get("x-qrisgate-timestamp"), secret)) {
    return NextResponse.json({ error: "Invalid signature or timestamp" }, { status: 401 });
  }
  let json: unknown;
  try { json = JSON.parse(rawBody.toString("utf8")); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const parsed = QrisgateEventSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid event payload" }, { status: 400 });
  const eventId = parsed.data.event_id || request.headers.get("x-qrisgate-delivery-id");
  if (!eventId || eventId.length > 256) return NextResponse.json({ error: "Event/delivery ID wajib" }, { status: 400 });

  let created = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    created = await Promise.race([
      enqueueQrisgateEvent(eventId, parsed.data),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Inbox timeout")), 3_500); }),
    ]);
  } catch {
    // Never ACK an event before it is saved: let QRISGate retry a DB outage.
    return NextResponse.json({ error: "Inbox unavailable, please retry" }, { status: 503 });
  } finally {
    if (timer) clearTimeout(timer);
  }

  // Best-effort inline delivery for serverless (Vercel) deployments without a separate worker.
  // Any interrupted step stays in qrisgateInbox / qrisgateFulfillmentJobs for cron fallback.
  if (created) {
    let inlineTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        processQrisgateEventNow(eventId, parsed.data.external_order_id),
        new Promise<void>((resolve) => { inlineTimer = setTimeout(resolve, 5_000); }),
      ]);
    } catch (error) {
      console.error("[QRISGATE_WEBHOOK_INLINE_RETRY]", eventId, error);
    } finally {
      if (inlineTimer) clearTimeout(inlineTimer);
    }
  }

  return NextResponse.json({ received: true, duplicate: !created });
}

export async function GET() {
  return NextResponse.json({ status: "active", service: "qrisgate-payment-webhook" });
}
