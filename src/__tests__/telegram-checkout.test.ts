import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase/rtdb", () => ({
  getData: vi.fn(async () => null),
  updatePaths: vi.fn(async () => {}),
}));
vi.mock("@/lib/services/productService", () => ({
  getAllProducts: vi.fn(), getProductById: vi.fn(),
}));
vi.mock("@/lib/services/orderService", () => ({
  getOrderById: vi.fn(), setOrderStatus: vi.fn(),
}));
vi.mock("@/lib/services/paymentService", () => ({
  checkoutForTelegramUser: vi.fn(), getPaymentByOrderId: vi.fn(),
}));
vi.mock("@/lib/services/qrisgateService", () => ({
  syncQrisgateOrder: vi.fn(),
  processQrisgateFulfillmentForOrder: vi.fn(),
}));

import { bot } from "@/lib/telegram/bot";
import { checkoutForTelegramUser } from "@/lib/services/paymentService";
import { getProductById } from "@/lib/services/productService";
import type { ApiResponse } from "grammy/types";
import { InputFile } from "grammy";
import { providerPngDataUrl } from "./fixtures/qrImage";

const apiCalls: Array<{ method: string; payload: unknown }> = [];
let updateId = 0;
let failPhoto = false;

function checkoutResult(quantity = 1, qrImageBase64: string | null = providerPngDataUrl) {
  return {
    order: { orderId: "TG-20261124-ABC123", productNameSnapshot: "Product", quantity } as any,
    payment: { totalAmount: 5000 * quantity + 7, uniqueCode: 7, expiresAt: Date.now() + 900000 } as any,
    checkoutUrl: "https://qrisgate.web.id/pay/trx_test",
    qrImageBase64,
  };
}

beforeAll(() => {
  bot.botInfo = {
    id: 100, is_bot: true, first_name: "Test store", username: "test_store_bot",
    can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false,
    can_connect_to_business: false, has_main_web_app: false,
    has_topics_enabled: false, allows_users_to_create_topics: false,
    can_manage_bots: false, supports_join_request_queries: false,
  };
  // Intercept every Telegram request; exercise real grammY handlers offline.
  bot.api.config.use(async (_previous, method, payload) => {
    apiCalls.push({ method, payload });
    if (method === "sendPhoto" && failPhoto) {
      return { ok: false, error_code: 400, description: "Photo upload unavailable" };
    }
    const result = method === "answerCallbackQuery" ? true : {
      message_id: 20, date: 0, chat: { id: 42, type: "private", first_name: "Buyer" },
    };
    return { ok: true, result } as ApiResponse<any>;
  });
});

beforeEach(() => {
  vi.clearAllMocks(); apiCalls.length = 0;
  failPhoto = false;
  vi.mocked(checkoutForTelegramUser).mockImplementation(async (_userId, _productId, quantity = 1) => checkoutResult(quantity));
  vi.mocked(getProductById).mockResolvedValue({
    id: "plan_2026", name: "Product", price: 5000, active: true, type: "TEXT",
    stats: { available: 0, reserved: 0, sold: 0, disabled: 0, updatedAt: 0 },
  } as any);
});

async function click(data: string) {
  await bot.handleUpdate({
    update_id: ++updateId,
    callback_query: {
      id: `callback-${updateId}`, chat_instance: "test-chat", data,
      from: { id: 42, is_bot: false, first_name: "Buyer" },
      message: { message_id: 10, date: 0, chat: { id: 42, type: "private", first_name: "Buyer" }, text: "Product" },
    },
  });
}

describe("Telegram product purchase callbacks", () => {
  it.each([
    ["buy:gmail-fresh:1", "gmail-fresh", 1],
    ["buy:gmail-fresh:2", "gmail-fresh", 2],
    ["buy:canva-pro-invit-1-bulan:5", "canva-pro-invit-1-bulan", 5],
    ["buy:gemini-pro-3-bulan", "gemini-pro-3-bulan", 1],
    ["buy:plan_2026:3", "plan_2026", 3],
    ["buy:plan_2026", "plan_2026", 1],
    ["buy_gmail-fresh_2", "gmail-fresh", 2],
    ["buy_gmail-fresh", "gmail-fresh", 1],
  ] as const)("routes %s to the correct product and quantity", async (data, productId, quantity) => {
    await click(data);
    expect(checkoutForTelegramUser).toHaveBeenCalledTimes(1);
    expect(checkoutForTelegramUser).toHaveBeenCalledWith("42", productId, quantity, { paymentMethod: "QRIS" });
    expect(apiCalls).toContainEqual(expect.objectContaining({ method: "sendPhoto", payload: expect.objectContaining({ caption: expect.stringContaining(`Rp${5000 * quantity + 7}`) }) }));
  });

  it("uploads the provider PNG unchanged with payment instructions and status controls", async () => {
    await click("buy:gmail-fresh:2");
    const payload = apiCalls.find(({ method }) => method === "sendPhoto")!.payload as {
      photo: InputFile; caption: string; reply_markup: { inline_keyboard: Array<Array<Record<string, string>>> };
    };
    expect(payload.photo).toBeInstanceOf(InputFile);
    expect(await payload.photo.toRaw()).toEqual(Buffer.from(providerPngDataUrl.split(",")[1], "base64"));
    expect(payload.caption).toContain("Rp10007");
    expect(payload.caption).toContain("Jangan dibulatkan");
    expect(payload.caption.length).toBeLessThanOrEqual(1024);
    expect(payload.reply_markup.inline_keyboard.flat()).toContainEqual(expect.objectContaining({ callback_data: "chk_TG-20261124-ABC123" }));
    expect(apiCalls.some(({ method }) => method === "sendMessage")).toBe(false);
  });

  it.each([null, "not-an-image", "data:image/png;base64,aW52YWxpZA==", "data:image/png;base64,%%%"])("uses the same checkout URL when the image is missing or invalid (%s)", async (image) => {
    vi.mocked(checkoutForTelegramUser).mockResolvedValueOnce(checkoutResult(1, image));
    await click("buy:gmail-fresh:1");
    expect(checkoutForTelegramUser).toHaveBeenCalledTimes(1);
    expect(apiCalls.some(({ method }) => method === "sendPhoto")).toBe(false);
    expect(apiCalls).toContainEqual(expect.objectContaining({ method: "sendMessage", payload: expect.objectContaining({ text: expect.stringContaining("https://qrisgate.web.id/pay/trx_test") }) }));
  });

  it("falls back to the existing checkout URL when Telegram rejects the photo", async () => {
    failPhoto = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await click("buy:gmail-fresh:1");
      expect(checkoutForTelegramUser).toHaveBeenCalledTimes(1);
      expect(apiCalls.filter(({ method }) => method === "sendPhoto")).toHaveLength(1);
      expect(apiCalls).toContainEqual(expect.objectContaining({ method: "sendMessage", payload: expect.objectContaining({ text: expect.stringContaining("https://qrisgate.web.id/pay/trx_test") }) }));
    } finally { warn.mockRestore(); }
  });

  it.each(["prod:plan_2026", "prod_plan_2026"])("preserves the complete product ID in %s", async (data) => {
    await click(data);
    expect(getProductById).toHaveBeenCalledWith("plan_2026");
    expect(checkoutForTelegramUser).not.toHaveBeenCalled();
  });

  it.each(["buy:gmail-fresh:0", "buy:gmail-fresh:101", "buy:gmail-fresh:9007199254740992"])("rejects invalid quantity in %s before checkout", async (data) => {
    await click(data);
    expect(checkoutForTelegramUser).not.toHaveBeenCalled();
    expect(apiCalls).toContainEqual(expect.objectContaining({ method: "sendMessage", payload: expect.objectContaining({ text: expect.stringContaining("1 dan 100") }) }));
  });

  it("asks the buyer to reopen the catalog for a removed product", async () => {
    vi.mocked(checkoutForTelegramUser).mockRejectedValueOnce(new Error("Produk tidak tersedia"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await click("buy:gmail-fresh:1");
      expect(apiCalls).toContainEqual(expect.objectContaining({ method: "sendMessage", payload: expect.objectContaining({ text: expect.stringContaining("Buka kembali katalog") }) }));
    } finally { log.mockRestore(); }
  });
});
