import { Bot, InlineKeyboard, InputFile } from "grammy";
import { getData, updatePaths } from "@/lib/firebase/rtdb";
import { getAllProducts, getProductById } from "@/lib/services/productService";
import { createOrder, getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { initiatePaymentForOrder } from "@/lib/services/paymentService";
import type { TelegramUser, Order, Product } from "@/types/database";

const token = process.env.TELEGRAM_BOT_TOKEN || "DUMMY_BOT_TOKEN";
export const bot = new Bot(token);

// In-memory buy session tracker: userId -> { productId, timestamp }
const userBuySession = new Map<string, { productId: string; timestamp: number }>();

// Global Error Handler to prevent polling crashes
bot.catch((err) => {
  const ctx = err.ctx;
  console.error(`[TELEGRAM_BOT_ERROR] Error while handling update ${ctx?.update?.update_id}:`, err.error);
});

function getStoreName(): string {
  return process.env.STORE_NAME || "AutoStore";
}

/**
 * Middleware to record or update buyer metadata in /users/{telegramUserId}
 */
bot.use(async (ctx, next) => {
  try {
    const from = ctx.from;
    if (from && from.id) {
      const userId = String(from.id);
      const now = Date.now();
      const userRecord: TelegramUser = {
        telegramUserId: userId,
        username: from.username || null,
        firstName: from.first_name || null,
        createdAt: now,
        lastSeenAt: now,
      };

      const existing = await getData<TelegramUser>(`users/${userId}`);
      if (!existing) {
        await updatePaths({ [`users/${userId}`]: userRecord });
      } else {
        await updatePaths({
          [`users/${userId}/lastSeenAt`]: now,
          [`users/${userId}/username`]: from.username || null,
          [`users/${userId}/firstName`]: from.first_name || null,
        });
      }
    }
  } catch (err) {
    console.error("[TELEGRAM_USER_TRACK_ERROR]", err);
  }
  return next();
});

// Helper: Build Product Detail View and Keyboard
function buildProductDetailPayload(
  product: Product & { stats: { available: number; reserved: number; sold: number } },
  userId: string
) {
  const isLicenseKey = product.type === "LICENSE_KEY";
  const availableStock = product.stats?.available || 0;
  const isAvailable = !isLicenseKey || availableStock > 0;

  const fulfillmentTypeDesc =
    product.type === "LICENSE_KEY"
      ? "Kunci Lisensi / Akun Unik (Instan)"
      : product.type === "TEXT"
      ? "Link / Panduan Teks (Instan)"
      : "File Dokumen Telegram (Instan)";

  const stockDesc = isLicenseKey
    ? isAvailable
      ? `Tersedia (${availableStock} unit)`
      : "Stok Habis"
    : "Selalu Tersedia";

  if (!isAvailable) {
    return {
      text: `📦 <b>${product.name}</b>\n\n❌ <b>Maaf, stok produk ini sedang habis.</b>\n\nSilakan pilih produk lainnya.`,
      keyboard: new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog"),
      isAvailable: false,
    };
  }

  // Set active buy session for chat-based typing
  userBuySession.set(userId, { productId: product.id, timestamp: Date.now() });

  const maxQty = isLicenseKey ? availableStock : 99;

  const text =
    `📦 <b>${product.name}</b>\n\n` +
    `💵 <b>Harga Satuan:</b> Rp${product.price.toLocaleString("id-ID")}\n` +
    `⚡ <b>Pengiriman:</b> ${fulfillmentTypeDesc}\n` +
    `📊 <b>Status Stok:</b> ${stockDesc}\n\n` +
    `📝 <b>Deskripsi:</b>\n${product.description || "Tidak ada deskripsi tambahan."}\n\n` +
    `💬 <b>PILIH JUMLAH PEMBELIAN:</b>\n` +
    `👉 <b>Ketik jumlah di chat</b> (misal ketik: <code>1</code> atau <code>2</code>)\n` +
    `<i>Atau klik tombol pilihan cepat di bawah:</i>`;

  const keyboard = new InlineKeyboard();

  // Quick preset buttons
  if (maxQty >= 1) {
    const presets = [1, 2, 3, 5].filter((p) => p <= maxQty);
    for (const p of presets) {
      keyboard.text(`Beli ${p}x`, `buy:${product.id}:${p}`);
    }
    if (maxQty > 5) {
      keyboard.text(`Beli Max (${maxQty}x)`, `buy:${product.id}:${maxQty}`);
    }
    keyboard.row();
  }

  keyboard.text("« Kembali ke Katalog", "menu_catalog");

  return { text, keyboard, isAvailable: true };
}

// /start command with Deep-Linking Support (e.g. /start prod_gmail-fresh or /start gmail-fresh)
bot.command("start", async (ctx) => {
  const userId = String(ctx.from?.id);
  userBuySession.delete(userId);

  const payload = ctx.match?.trim(); // deep link payload
  if (payload) {
    const cleanId = payload.replace(/^prod[_:]/, "");
    const product = await getProductById(cleanId);
    if (product && product.active) {
      const { text, keyboard } = buildProductDetailPayload(product, userId);
      await ctx.reply(text, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      return;
    }
  }

  const storeName = getStoreName();
  const text = `👋 Selamat datang di <b>${storeName}</b>!\n\nLayanan pembelian produk digital otomatis 24 jam dengan pembayaran QRIS.\n\nSilakan pilih menu di bawah:`;

  const keyboard = new InlineKeyboard()
    .text("🛍 Katalog Produk", "menu_catalog")
    .text("📦 Pesanan Saya", "menu_my_orders")
    .row()
    .text("💬 Bantuan & Support", "menu_help");

  await ctx.reply(text, {
    parse_mode: "HTML",
    reply_markup: keyboard,
  });
});

// /cancel command
bot.command("cancel", async (ctx) => {
  const userId = String(ctx.from?.id);
  userBuySession.delete(userId);
  await ctx.reply("❌ Pembelian dibatalkan.", {
    reply_markup: new InlineKeyboard().text("🛍 Katalog Produk", "menu_catalog"),
  });
});

// Callback: Main Menu
bot.callbackQuery("menu_start", async (ctx) => {
  await ctx.answerCallbackQuery();
  const userId = String(ctx.from?.id);
  userBuySession.delete(userId);

  const storeName = getStoreName();
  const text = `👋 Selamat datang di <b>${storeName}</b>!\n\nSilakan pilih menu di bawah:`;

  const keyboard = new InlineKeyboard()
    .text("🛍 Katalog Produk", "menu_catalog")
    .text("📦 Pesanan Saya", "menu_my_orders")
    .row()
    .text("💬 Bantuan & Support", "menu_help");

  try {
    await ctx.editMessageText(text, {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
  } catch {
    await ctx.reply(text, {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
  }
});

// Callback: Catalog List
bot.callbackQuery("menu_catalog", async (ctx) => {
  await ctx.answerCallbackQuery();
  const userId = String(ctx.from?.id);
  userBuySession.delete(userId);

  const products = await getAllProducts();
  const activeProducts = products.filter((p) => p.active);

  if (activeProducts.length === 0) {
    const emptyKeyboard = new InlineKeyboard().text("« Menu Utama", "menu_start");
    return ctx.editMessageText("🛍 Saat ini belum ada produk aktif di katalog.", {
      reply_markup: emptyKeyboard,
    });
  }

  const text = "🛍 <b>Katalog Produk Tersedia:</b>\n\nSilakan pilih produk untuk melihat detail dan melakukan pembelian:";
  const keyboard = new InlineKeyboard();

  activeProducts.forEach((p) => {
    const isAvailable = p.type !== "LICENSE_KEY" || (p.stats.available || 0) > 0;
    const stockTag = isAvailable ? `(Rp${p.price.toLocaleString("id-ID")})` : "❌ HABIS";

    keyboard
      .text(`${p.name} ${stockTag}`, `prod:${p.id}`)
      .row();
  });

  keyboard.text("« Kembali ke Menu Utama", "menu_start");

  await ctx.editMessageText(text, {
    parse_mode: "HTML",
    reply_markup: keyboard,
  });
});

// Helper: Process checkout and deliver Midtrans QRIS
async function processCheckout(
  ctx: any,
  userId: string,
  productId: string,
  quantity: number = 1
) {
  const targetQty = Math.max(1, Math.floor(quantity || 1));
  try {
    // 1. Create order & atomically reserve stock
    const order = await createOrder(userId, productId, targetQty);

    // 2. Initiate Dynamic QRIS payment
    const { qrCodeBuffer, qrisUrl, simulatorUrl } =
      await initiatePaymentForOrder(order.orderId);

    const payUrl = qrisUrl || simulatorUrl;

    const expiryDate = new Date(order.expiresAt).toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    });

    const caption = `🧾 <b>ORDER #${order.orderId}</b>\n\n` +
      `📦 <b>Produk:</b> ${order.productNameSnapshot}\n` +
      `🔢 <b>Jumlah:</b> <b>${order.quantity || 1} unit</b>\n` +
      `💵 <b>Total Pembayaran:</b> <b>Rp${order.amount.toLocaleString("id-ID")}</b>\n` +
      `📊 <b>Status:</b> ⏳ Menunggu Pembayaran\n\n` +
      `⏰ <b>Berlaku Sampai:</b> ${expiryDate} WIB (15 Menit)\n\n` +
      `🔗 <b>Link QR / Simulator:</b> <a href="${payUrl}">Klik di sini untuk Bayar / Buka QR</a>\n\n` +
      `<i>Scan kode QRIS di atas menggunakan aplikasi mobile banking atau e-wallet apa saja (GoPay, OVO, Dana, ShopeePay, BCA, Livin, dll).</i>\n\n` +
      `⚡ <i>Produk (${order.quantity || 1} unit) akan langsung dikirim otomatis setelah pembayaran terverifikasi.</i>`;

    const keyboard = new InlineKeyboard()
      .url("📲 Buka QR / Bayar di Simulator", payUrl)
      .row()
      .text("🔄 Cek Status Pembayaran", `chk_${order.orderId}`)
      .row()
      .text("❌ Batalkan Pesanan", `cnl_${order.orderId}`);

    let sentMessageId: number | undefined;
    try {
      const sentMessage = await ctx.replyWithPhoto(
        new InputFile(qrCodeBuffer, "qris.png"),
        {
          caption,
          parse_mode: "HTML",
          reply_markup: keyboard,
        }
      );
      sentMessageId = sentMessage.message_id;
    } catch (photoErr) {
      console.warn("[REPLY_PHOTO_FAILED_FALLBACK_TEXT]", photoErr);
      const sentMessage = await ctx.reply(caption, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      sentMessageId = sentMessage.message_id;
    }

    if (sentMessageId) {
      await updatePaths({
        [`orders/${order.orderId}/telegramMessageId`]: sentMessageId,
      });
    }
  } catch (err: unknown) {
    console.error("[TELEGRAM_BUY_ERROR]", err);
    let errorMsg = "❌ Terjadi kendala saat membuat pesanan. Silakan coba lagi nanti.";

    if (err instanceof Error) {
      if (err.message === "STOK_HABIS" || err.message === "STOK_KURANG") {
        errorMsg = "❌ Maaf, stok produk tidak mencukupi untuk jumlah yang diminta.";
      } else if (err.message.includes("Midtrans Charge Error")) {
        errorMsg = `❌ Kendala Payment Gateway: ${err.message}`;
      }
    }

    await ctx.reply(errorMsg, {
      reply_markup: new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog"),
    });
  }
}

// Callback: No-op for informational buttons
bot.callbackQuery("noop", async (ctx) => {
  await ctx.answerCallbackQuery();
});

// Callback: Product Detail (prod:<id> or prod_<id>)
bot.callbackQuery(/^(?:prod:|prod_)(.+?)(?::|_(\d+))?$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const productId = ctx.match[1];
  const userId = String(ctx.from?.id);
  const product = await getProductById(productId);

  if (!product || !product.active) {
    const keyboard = new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog");
    return ctx.editMessageText("⚠️ Produk tidak ditemukan atau sudah dinonaktifkan.", {
      reply_markup: keyboard,
    });
  }

  const { text, keyboard } = buildProductDetailPayload(product, userId);

  try {
    await ctx.editMessageText(text, {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
  } catch {
    await ctx.reply(text, {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
  }
});

// Callback: Buy / Checkout Product via button (buy:<productId> or buy:<productId>:<qty>)
bot.callbackQuery(/^(?:buy:|buy_)(.+?)(?::|_(\d+))?$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Memproses pesanan & QRIS..." });
  const productId = ctx.match[1];
  const quantity = ctx.match[2] ? parseInt(ctx.match[2], 10) : 1;
  const userId = String(ctx.from?.id);

  userBuySession.delete(userId);
  await processCheckout(ctx, userId, productId, quantity);
});

// Listener: Handle Chat Typing for Quantity (e.g. typing "1", "2", "5")
bot.on("message:text", async (ctx) => {
  const userId = String(ctx.from?.id);
  const text = ctx.message.text.trim();

  // If text is a command (starts with /), let grammY command router handle it
  if (text.startsWith("/")) return;

  const session = userBuySession.get(userId);
  if (!session) return;

  // Check session validity (max 15 mins)
  if (Date.now() - session.timestamp > 15 * 60 * 1000) {
    userBuySession.delete(userId);
    return;
  }

  const requestedQty = parseInt(text, 10);
  if (isNaN(requestedQty) || requestedQty <= 0) {
    return ctx.reply(
      "⚠️ Format tidak valid. Silakan <b>ketik angka jumlah</b> yang ingin Anda beli (contoh: <code>1</code> atau <code>2</code>), atau ketik /cancel untuk membatalkan.",
      { parse_mode: "HTML" }
    );
  }

  const product = await getProductById(session.productId);
  if (!product || !product.active) {
    userBuySession.delete(userId);
    return ctx.reply("⚠️ Produk tidak ditemukan atau sudah dinonaktifkan.", {
      reply_markup: new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog"),
    });
  }

  const isLicenseKey = product.type === "LICENSE_KEY";
  const availableStock = product.stats?.available || 0;

  if (isLicenseKey) {
    if (availableStock <= 0) {
      userBuySession.delete(userId);
      return ctx.reply("❌ Maaf, stok produk ini sedang habis.", {
        reply_markup: new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog"),
      });
    }

    if (requestedQty > availableStock) {
      return ctx.reply(
        `⚠️ Jumlah melebihi stok yang tersedia (Sisa stok: <b>${availableStock} unit</b>).\n\nSilakan ketik angka antara <b>1 sampai ${availableStock}</b>:`,
        { parse_mode: "HTML" }
      );
    }
  }

  // Clear session and proceed to checkout
  userBuySession.delete(userId);
  await ctx.reply(`⏳ Menyiapkan pesanan sebanyak <b>${requestedQty} unit</b>...`, { parse_mode: "HTML" });
  await processCheckout(ctx, userId, product.id, requestedQty);
});

// Callback: Check Order Status (chk_<orderId>)
bot.callbackQuery(/^chk_(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Memeriksa status pembayaran..." });
  const orderId = ctx.match[1];
  const order = await getOrderById(orderId);

  if (!order) {
    return ctx.reply("⚠️ Pesanan tidak ditemukan.");
  }

  if (order.status === "COMPLETED" || order.status === "PAID") {
    await ctx.reply(
      `✅ <b>Pesanan #${order.orderId} Sudah Berhasil!</b>\n\nProduk telah dikirimkan ke chat ini. Cek riwayat di menu Pesanan Saya.`,
      {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("📦 Pesanan Saya", "menu_my_orders"),
      }
    );
  } else if (order.status === "PAYMENT_EXPIRED" || order.status === "CANCELLED") {
    await ctx.reply(
      `❌ <b>Pesanan #${order.orderId} Telah ${order.status}</b>\n\nKode QRIS tidak dapat digunakan lagi. Silakan buat pesanan baru.`,
      {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("🛍 Belanja Lagi", "menu_catalog"),
      }
    );
  } else {
    await ctx.reply(
      `⏳ <b>Pesanan #${order.orderId}</b>\n\nStatus saat ini: <b>MENUNGGU PEMBAYARAN</b>\nTotal: Rp${order.amount.toLocaleString("id-ID")}\n\nSilakan selesaikan pembayaran QRIS Anda.`,
      {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard()
          .text("🔄 Cek Lagi", `chk_${order.orderId}`)
          .row()
          .text("❌ Batalkan", `cnl_${order.orderId}`),
      }
    );
  }
});

// Callback: Cancel Order (cnl_<orderId>)
bot.callbackQuery(/^cnl_(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Membatalkan pesanan..." });
  const orderId = ctx.match[1];
  const order = await getOrderById(orderId);

  if (!order || order.status !== "PAYMENT_PENDING") {
    return ctx.reply("⚠️ Pesanan tidak dapat dibatalkan.");
  }

  await setOrderStatus(orderId, "CANCELLED");

  await ctx.reply(
    `❌ <b>Pesanan #${orderId} Berhasil Dibatalkan.</b>\n\nStok produk telah dikembalikan.`,
    {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().text("🛍 Katalog Produk", "menu_catalog"),
    }
  );
});

// Callback: My Orders List
bot.callbackQuery("menu_my_orders", async (ctx) => {
  await ctx.answerCallbackQuery();
  const userId = String(ctx.from?.id);

  const userOrdersMap =
    (await getData<Record<string, { createdAt: number; status: string }>>(
      `ordersByUser/${userId}`
    )) || {};

  const orderIds = Object.keys(userOrdersMap);

  if (orderIds.length === 0) {
    const keyboard = new InlineKeyboard()
      .text("🛍 Belanja Sekarang", "menu_catalog")
      .row()
      .text("« Menu Utama", "menu_start");

    return ctx.editMessageText(
      "📦 <b>Pesanan Saya</b>\n\nAnda belum memiliki riwayat pesanan.",
      {
        parse_mode: "HTML",
        reply_markup: keyboard,
      }
    );
  }

  const fullOrders = await Promise.all(
    orderIds.slice(-5).map((id) => getData<Order>(`orders/${id}`))
  );

  let text = "📦 <b>Riwayat 5 Pesanan Terakhir Anda:</b>\n\n";
  const keyboard = new InlineKeyboard();

  fullOrders.reverse().forEach((ord) => {
    if (!ord) return;
    const statusIcon =
      ord.status === "COMPLETED"
        ? "✅"
        : ord.status === "PAID"
        ? "⚡"
        : ord.status === "PAYMENT_PENDING"
        ? "⏳"
        : "❌";

    text += `• <b>#${ord.orderId}</b>\n` +
      `  ${ord.productNameSnapshot} (${ord.quantity || 1} unit) — Rp${ord.amount.toLocaleString("id-ID")}\n` +
      `  Status: ${statusIcon} <code>${ord.status}</code>\n\n`;

    if (ord.status === "PAYMENT_PENDING") {
      keyboard.text(`🔍 Cek #${ord.orderId}`, `chk_${ord.orderId}`).row();
    }
  });

  keyboard.text("« Kembali ke Menu Utama", "menu_start");

  await ctx.editMessageText(text, {
    parse_mode: "HTML",
    reply_markup: keyboard,
  });
});

// Callback: Help / Support
bot.callbackQuery("menu_help", async (ctx) => {
  await ctx.answerCallbackQuery();
  const supportUser = process.env.SUPPORT_USERNAME || "@admin_toko";

  const text = `💬 <b>Pusat Bantuan &amp; Dukungan</b>\n\n` +
    `Jika Anda mengalami kendala pembayaran, kendala pesanan, atau memiliki pertanyaan:\n\n` +
    `👤 <b>Customer Service:</b> ${supportUser}\n` +
    `🕒 <b>Jam Operasional:</b> 24 Jam Otomatis (Support CS: 08.00 - 22.00 WIB)\n\n` +
    `<i>Saat menghubungi CS, sebutkan ID Pesanan Anda jika ada kendala transaksi.</i>`;

  const keyboard = new InlineKeyboard().text("« Menu Utama", "menu_start");

  await ctx.editMessageText(text, {
    parse_mode: "HTML",
    reply_markup: keyboard,
  });
});
