import { NextRequest, NextResponse } from "next/server";
import { webhookCallback } from "grammy";
import { safeSecretEquals } from "@/lib/security/timing";
import { bot } from "@/lib/telegram/bot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!expectedSecret) {
    return NextResponse.json({ error: "Telegram webhook belum dikonfigurasi" }, { status: 503 });
  }
  if (!safeSecretEquals(secretHeader, expectedSecret)) {
    console.warn("[TELEGRAM_WEBHOOK_UNAUTHORIZED] Invalid secret token received");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const handleUpdate = webhookCallback(bot, "std/http");
    return await handleUpdate(request);
  } catch (error) {
    console.error("[TELEGRAM_WEBHOOK_ERROR]", error);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: "active",
    service: "telegram-bot-webhook",
  });
}
