import { describe, it, expect } from "vitest";
import { bot } from "@/lib/telegram/bot";
import { GET } from "@/app/api/telegram/webhook/route";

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
});
