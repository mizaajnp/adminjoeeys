import { randomBytes } from "crypto";
import { bot } from "@/lib/telegram/bot";
import {
  getData,
  updatePaths,
  runTransaction,
  logAudit,
} from "@/lib/firebase/rtdb";
import {
  buildClaimUrl,
  CLAIM_EXPIRY_MS,
  formatCanvaClaimPayload,
  getProductCanvaInviteUrl,
  hashClaimToken,
  isCanvaInviteProduct,
} from "@/lib/store/canvaInvite";
import { getOrderById, releaseStockReservation, setOrderStatus } from "./orderService";
import { InlineKeyboard } from "grammy";
import type {
  FulfillmentRecord,
  InventoryItem,
  InviteClaimRecord,
  Product,
  ProductStats,
} from "@/types/database";

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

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
  if (!["PAID", "FULFILLING", "COMPLETED", "MANUAL_REVIEW"].includes(order.status) || !order.paidAt) {
    throw new Error("Fulfillment membutuhkan pembayaran terverifikasi");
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
    if (existing?.status === "SENT" && order.status === "FULFILLING") {
      await setOrderStatus(orderId, "COMPLETED");
    }
    // An interrupted Telegram send has an ambiguous outcome. Escalate instead
    // of resending a possibly delivered credential after a worker restart.
    if (existing?.status === "PROCESSING" && now - existing.updatedAt > 120_000) {
      await updatePaths({ [`fulfillments/${orderId}/status`]: "MANUAL_REVIEW" });
      await setOrderStatus(orderId, "MANUAL_REVIEW");
      return { ...existing, status: "MANUAL_REVIEW" };
    }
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
    await setOrderStatus(orderId, "FULFILLING");
    let payloadToDeliver = "";
    let claimUrl: string | null = null;
    const product = await getData<Product>(`products/${order.productId}`);
    if (!product || (order.productTypeSnapshot === "TELEGRAM_FILE" && !product.telegramFileId)) {
      throw new Error("Konten produk untuk fulfillment tidak tersedia");
    }

    if (product && isCanvaInviteProduct(product)) {
      const canvaUrl = getProductCanvaInviteUrl(product)!;
      const maxUses = Math.max(1, order.quantity ?? 1);

      // The product may have been switched to Canva auto-claim after this order
      // reserved inventory. Return that stock so it is not stuck as RESERVED.
      const reservedStock = order.stockIds || (order.stockId ? [order.stockId] : []);
      if (reservedStock.length > 0) {
        await releaseStockReservation(order.productId, reservedStock, orderId);
      }
      const existingClaim = await getData<{
        tokenHash: string;
        claimUrl: string;
      }>(`inviteClaimsByOrder/${orderId}`);

      if (existingClaim?.claimUrl) {
        claimUrl = existingClaim.claimUrl;
      } else {
        const rawToken = randomBytes(32).toString("hex");
        const tokenHash = hashClaimToken(rawToken);
        claimUrl = buildClaimUrl(rawToken);

        const claimRecord: InviteClaimRecord = {
          tokenHash,
          orderId,
          productId: order.productId,
          productName: order.productNameSnapshot,
          customerEmail: order.customerEmail || null,
          maxUses,
          usedCount: 0,
          targetUrl: canvaUrl,
          createdAt: now,
          expiresAt: now + CLAIM_EXPIRY_MS,
          lastClaimedAt: null,
        };

        await updatePaths({
          [`inviteClaims/${tokenHash}`]: claimRecord,
          [`inviteClaimsByOrder/${orderId}`]: {
            tokenHash,
            claimUrl,
            customerEmail: order.customerEmail || null,
            maxUses,
            createdAt: now,
          },
        });

        await logAudit("CANVA_CLAIM_CREATED", "system", `order:${orderId}`, {
          productId: order.productId,
          customerEmail: order.customerEmail || null,
          maxUses,
        });
      }

      payloadToDeliver = formatCanvaClaimPayload(
        product.canvaInviteUrl ? canvaUrl : (product.textPayload || canvaUrl),
        claimUrl,
        order.customerEmail || null,
        maxUses
      );
    } else if (order.productTypeSnapshot === "LICENSE_KEY") {
      const stockList = order.stockIds || (order.stockId ? [order.stockId] : []);
      if (stockList.length === 0) {
        throw new Error("Order tidak memiliki item stockId yang terasosiasi");
      }

      const deliveredItems: string[] = [];
      const pathUpdates: Record<string, unknown> = {};
      let newlySold = 0;

      for (const stockId of stockList) {
        let changed = false;
        const sold = await runTransaction<InventoryItem>(`inventory/${order.productId}/${stockId}`, (current) => {
          changed = false;
          if (!current || current.orderId !== orderId) return;
          if (current.status === "SOLD") return current;
          if (current.status !== "RESERVED") return;
          changed = true;
          return { ...current, status: "SOLD", soldAt: now, updatedAt: now };
        });
        if (!sold.committed || !sold.snapshot) throw new Error(`Stock ${stockId} bukan milik pesanan ini`);
        deliveredItems.push(sold.snapshot.payload);
        if (changed) newlySold++;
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
        reserved: Math.max(0, (currentStats.reserved || 0) - newlySold),
        sold: (currentStats.sold || 0) + newlySold,
        updatedAt: now,
      };

      pathUpdates[`productStats/${order.productId}`] = newStats;
      await updatePaths(pathUpdates);
    } else if (order.productTypeSnapshot === "TEXT") {
      payloadToDeliver = product?.textPayload || "Akses produk digital";
    }

    // 3. Deliver via web storage (for WEB orders) or Telegram chat (for TELEGRAM orders)
    let sentMessageId: number | null = null;
    if (order.source === "WEB") {
      if (order.productTypeSnapshot === "TELEGRAM_FILE") {
        throw new Error("Produk TELEGRAM_FILE tidak mendukung pengiriman web langsung");
      }
    } else {
      const keyboard = new InlineKeyboard()
        .text("📦 Pesanan Saya", "menu_my_orders")
        .row()
        .text("🛍 Belanja Lagi", "menu_catalog");

      if (order.productTypeSnapshot === "TELEGRAM_FILE" && product?.telegramFileId) {
        const caption = `✅ <b>PEMBAYARAN DITERIMA &amp; PRODUK DIKIRIM!</b>\n\n` +
          `🧾 <b>Order:</b> <code>#${order.orderId}</code>\n` +
          `📦 <b>Produk:</b> ${escapeHtml(order.productNameSnapshot)}\n` +
          `💵 <b>Total:</b> Rp${order.totalAmount ?? order.amount}\n\n` +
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
          `📦 <b>Produk:</b> ${escapeHtml(order.productNameSnapshot)}\n` +
          `💵 <b>Total:</b> Rp${order.totalAmount ?? order.amount}\n\n` +
          `🔑 <b>Detail Akun / Lisensi / Akses Anda:</b>\n` +
          `<pre>${escapeHtml(payloadToDeliver)}</pre>\n\n` +
          `⚠️ <i>Simpan data ini dengan aman. Jika ada kendala pemakaian, hubungi CS kami. Terima kasih atas pembelian Anda!</i>`;

        const msg = await bot.api.sendMessage(order.telegramUserId, text, {
          parse_mode: "HTML",
          reply_markup: keyboard,
        });
        sentMessageId = msg.message_id;
      }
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
      ...(claimUrl ? { claimUrl } : {}),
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
      channel: order.source || "TELEGRAM",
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
