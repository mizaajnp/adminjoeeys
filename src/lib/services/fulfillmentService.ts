import { bot } from "@/lib/telegram/bot";
import {
  getData,
  updatePaths,
  runTransaction,
  logAudit,
} from "@/lib/firebase/rtdb";
import { getOrderById, setOrderStatus } from "./orderService";
import { InlineKeyboard } from "grammy";
import type {
  FulfillmentRecord,
  InventoryItem,
  Product,
  ProductStats,
} from "@/types/database";

/**
 * Executes automated fulfillment for a paid order with concurrency protection.
 */
export async function executeFulfillment(
  orderId: string
): Promise<FulfillmentRecord> {
  const order = await getOrderById(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} tidak ditemukan`);
  }

  const now = Date.now();

  // 1. Concurrency guard: Claim fulfillment lock via RTDB transaction
  const claimResult = await runTransaction<FulfillmentRecord>(
    `fulfillments/${orderId}`,
    (current) => {
      if (!current) {
        return {
          orderId,
          telegramUserId: order.telegramUserId,
          productId: order.productId,
          productType: order.productTypeSnapshot,
          stockId: order.stockId || null,
          status: "PROCESSING",
          deliveredPayload: null,
          telegramMessageId: null,
          error: null,
          attempts: 1,
          createdAt: now,
          updatedAt: now,
          deliveredAt: null,
        };
      }

      // If already SENT or currently PROCESSING, do not re-fulfill
      if (current.status === "SENT" || current.status === "PROCESSING") {
        return; // Abort transaction
      }

      return {
        ...current,
        status: "PROCESSING",
        attempts: (current.attempts || 0) + 1,
        updatedAt: now,
        error: null,
      };
    }
  );

  if (!claimResult.committed || !claimResult.snapshot) {
    const existing = await getData<FulfillmentRecord>(`fulfillments/${orderId}`);
    return (
      existing || {
        orderId,
        telegramUserId: order.telegramUserId,
        productId: order.productId,
        productType: order.productTypeSnapshot,
        status: "SENT",
        attempts: 1,
        createdAt: now,
        updatedAt: now,
      }
    );
  }

  // 2. Perform delivery according to product type
  try {
    let payloadToDeliver = "";
    const product = await getData<Product>(`products/${order.productId}`);

    if (order.productTypeSnapshot === "LICENSE_KEY") {
      const stockList = order.stockIds || (order.stockId ? [order.stockId] : []);
      if (stockList.length === 0) {
        throw new Error("Order tidak memiliki item stockId yang terasosiasi");
      }

      const deliveredItems: string[] = [];
      const pathUpdates: Record<string, unknown> = {};

      for (const stockId of stockList) {
        const stockItem = await getData<InventoryItem>(
          `inventory/${order.productId}/${stockId}`
        );

        if (!stockItem) {
          throw new Error(`Stock item ${stockId} tidak ditemukan di database`);
        }

        deliveredItems.push(stockItem.payload);

        // Mark stock as SOLD and update index
        const soldItem: InventoryItem = {
          ...stockItem,
          status: "SOLD",
          soldAt: now,
          updatedAt: now,
        };

        pathUpdates[`inventory/${order.productId}/${stockId}`] = soldItem;
        pathUpdates[`inventoryByStatus/${order.productId}/RESERVED/${stockId}`] = null;
        pathUpdates[`inventoryByStatus/${order.productId}/SOLD/${stockId}`] = true;
      }

      payloadToDeliver =
        deliveredItems.length > 1
          ? deliveredItems
              .map((p, idx) => `📦 [Akun #${idx + 1}]\n${p}`)
              .join("\n\n")
          : deliveredItems[0] || "";

      const currentStats = (await getData<ProductStats>(
        `productStats/${order.productId}`
      )) || {
        available: 0,
        reserved: 0,
        sold: 0,
        disabled: 0,
        updatedAt: now,
      };

      const newStats: ProductStats = {
        ...currentStats,
        reserved: Math.max(0, (currentStats.reserved || 0) - stockList.length),
        sold: (currentStats.sold || 0) + stockList.length,
        updatedAt: now,
      };

      pathUpdates[`productStats/${order.productId}`] = newStats;
      await updatePaths(pathUpdates);
    } else if (order.productTypeSnapshot === "TEXT") {
      payloadToDeliver = product?.textPayload || "Akses produk digital";
    }

    // 3. Send Telegram delivery message to buyer
    let sentMessageId: number | null = null;
    const keyboard = new InlineKeyboard()
      .text("📦 Pesanan Saya", "menu_my_orders")
      .row()
      .text("🛍 Belanja Lagi", "menu_catalog");

    if (order.productTypeSnapshot === "TELEGRAM_FILE" && product?.telegramFileId) {
      const caption = `✅ <b>PEMBAYARAN DITERIMA &amp; PRODUK DIKIRIM!</b>\n\n` +
        `🧾 <b>Order:</b> <code>#${order.orderId}</code>\n` +
        `📦 <b>Produk:</b> ${order.productNameSnapshot}\n` +
        `💵 <b>Total:</b> Rp${order.amount.toLocaleString("id-ID")}\n\n` +
        `<i>File produk digital Anda telah terlampir di atas. Terima kasih atas pembelian Anda!</i>`;

      const msg = await bot.api.sendDocument(
        order.telegramUserId,
        product.telegramFileId,
        { caption, parse_mode: "HTML", reply_markup: keyboard }
      );
      sentMessageId = msg.message_id;
    } else {
      const text = `✅ <b>PEMBAYARAN DITERIMA &amp; PRODUK DIKIRIM!</b>\n\n` +
        `🧾 <b>Order:</b> <code>#${order.orderId}</code>\n` +
        `📦 <b>Produk:</b> ${order.productNameSnapshot}\n` +
        `💵 <b>Total:</b> Rp${order.amount.toLocaleString("id-ID")}\n\n` +
        `🔑 <b>Detail Akun / Lisensi / Akses Anda:</b>\n` +
        `<pre>${payloadToDeliver}</pre>\n\n` +
        `⚠️ <i>Simpan data ini dengan aman. Jika ada kendala pemakaian, hubungi CS kami. Terima kasih atas pembelian Anda!</i>`;

      const msg = await bot.api.sendMessage(order.telegramUserId, text, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      sentMessageId = msg.message_id;
    }

    // 4. Update fulfillment to SENT and order to COMPLETED
    const completedFulfillment: FulfillmentRecord = {
      orderId,
      telegramUserId: order.telegramUserId,
      productId: order.productId,
      productType: order.productTypeSnapshot,
      stockId: order.stockId || null,
      status: "SENT",
      deliveredPayload: payloadToDeliver,
      telegramMessageId: sentMessageId,
      error: null,
      attempts: claimResult.snapshot.attempts,
      createdAt: claimResult.snapshot.createdAt,
      updatedAt: now,
      deliveredAt: now,
    };

    await updatePaths({
      [`fulfillments/${orderId}`]: completedFulfillment,
    });

    await setOrderStatus(orderId, "COMPLETED");

    await logAudit("FULFILLMENT_SUCCESS", "system", `order:${orderId}`, {
      sentMessageId,
      productType: order.productTypeSnapshot,
    });

    return completedFulfillment;
  } catch (deliveryError: unknown) {
    const errorMsg =
      deliveryError instanceof Error
        ? deliveryError.message
        : "Telegram delivery error";

    console.error(`[FULFILLMENT_FAILED] Order ${orderId}:`, deliveryError);

    const failedFulfillment: FulfillmentRecord = {
      ...claimResult.snapshot,
      status: "FAILED",
      error: errorMsg,
      updatedAt: now,
    };

    await updatePaths({
      [`fulfillments/${orderId}`]: failedFulfillment,
    });

    try {
      await setOrderStatus(orderId, "MANUAL_REVIEW");
    } catch {
      // ignore state transition error if already review
    }

    await logAudit("FULFILLMENT_FAILED", "system", `order:${orderId}`, {
      error: errorMsg,
    });

    return failedFulfillment;
  }
}

/**
 * Retries failed fulfillment for admin operations.
 */
export async function retryFulfillment(
  orderId: string,
  actor: string
): Promise<FulfillmentRecord> {
  const fulfillment = await getData<FulfillmentRecord>(`fulfillments/${orderId}`);
  if (fulfillment && fulfillment.status === "SENT") {
    return fulfillment;
  }

  await logAudit("FULFILLMENT_RETRY", actor, `order:${orderId}`);
  return executeFulfillment(orderId);
}
