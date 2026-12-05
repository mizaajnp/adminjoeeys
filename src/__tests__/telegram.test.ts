import { afterEach, describe, it, expect, vi } from "vitest";
import { bot } from "@/lib/telegram/bot";
import { GET, POST } from "@/app/api/telegram/webhook/route";
import { NextRequest } from "next/server";

afterEach(() => vi.unstubAllEnvs());

describe("Telegram Bot & Webhook Foundation", () => {
  it("initializes grammY bot instance properly", () => {
    expect(bot).toBeDefined();
    expect(typeof bot.command).toBe("function");
    expect(typeof bot.callbackQuery).toBe("function");
  });

  it("handles GET on telegram webhook endpoint", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe("active");
    expect(data.service).toBe("telegram-bot-webhook");
  });
  it("rejects incoming updates when webhook auth is not configured", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    const response = await POST(new NextRequest("http://localhost/api/telegram/webhook", { method: "POST", body: "{}" }));
    expect(response.status).toBe(503);
  });
});
