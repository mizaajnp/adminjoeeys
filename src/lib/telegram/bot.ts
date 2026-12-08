import { Bot, InlineKeyboard, InputFile, type Context } from "grammy";
import { getData, updatePaths } from "@/lib/firebase/rtdb";
import { getAllProducts, getProductById } from "@/lib/services/productService";
import { getOrderById, setOrderStatus } from "@/lib/services/orderService";
import { checkoutForTelegramUser, getPaymentByOrderId } from "@/lib/services/paymentService";
import { processQrisgateFulfillmentForOrder, syncQrisgateOrder } from "@/lib/services/qrisgateService";
import { QrisgateError } from "@/lib/payment/qrisgate";
import { isCanvaInviteProduct } from "@/lib/store/canvaInvite";
import { decodeQrisImage } from "@/lib/telegram/qrImage";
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
  const isCanvaAutoClaim = isCanvaInviteProduct(product);
  const isLicenseKey = product.type === "LICENSE_KEY" && !isCanvaAutoClaim;
  const availableStock = product.stats?.available || 0;
  const isAvailable = !isLicenseKey || availableStock > 0;

  const fulfillmentTypeDesc = isCanvaAutoClaim
    ? "Undangan Canva Otomatis (Link Klaim 1x Pakai)"
    : product.type === "LICENSE_KEY"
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

  const maxQty = Math.min(isLicenseKey ? availableStock : 99, 100);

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
    const isAvailable = p.type !== "LICENSE_KEY" || isCanvaInviteProduct(p) || (p.stats.available || 0) > 0;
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

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Request QRIS and send the provider PNG directly to the buyer's Telegram chat.
async function processCheckout(
  ctx: Context,
  userId: string,
  productId: string,
  quantity: number = 1
) {
  try {
    const { order, payment, checkoutUrl, qrImageBase64 } = await checkoutForTelegramUser(userId, productId, quantity, { paymentMethod: "QRIS" });

    const expiryDate = new Date(payment.expiresAt).toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    });

    const details = `🧾 <b>ORDER #${order.orderId}</b>\n\n` +
      `📦 <b>Produk:</b> ${escapeHtml(order.productNameSnapshot)}\n` +
      `🔢 <b>Jumlah:</b> <b>${order.quantity || 1} unit</b>\n` +
      `💵 <b>Total Pembayaran:</b> <b>Rp${payment.totalAmount}</b>\n` +
      `Kode unik: Rp${payment.uniqueCode} (sudah termasuk total di atas).\n` +
      `📊 <b>Status:</b> ⏳ Menunggu Pembayaran\n\n` +
      `⏰ <b>Berlaku Sampai:</b> ${expiryDate} WIB\n\n` +
      `<b>Bayar nominal tepat termasuk kode unik. Jangan dibulatkan.</b>\n\n` +
      `⚡ <i>Produk (${order.quantity || 1} unit) akan langsung dikirim otomatis setelah pembayaran terverifikasi.</i>`;

    const keyboard = new InlineKeyboard()
      .text("🔄 Cek Status Pembayaran", `chk_${order.orderId}`)
      .row()
      .url("🔗 Halaman Pembayaran", checkoutUrl);
    const image = decodeQrisImage(qrImageBase64);
    let sentMessage;
    if (image) {
      const caption = details + "\n\n📲 Scan QRIS ini atau gunakan gambar tersimpan di aplikasi pembayaran Anda.";
      try {
        sentMessage = await ctx.replyWithPhoto(new InputFile(image, `qris-${order.orderId}.png`), {
          caption, parse_mode: "HTML", reply_markup: keyboard,
        });
      } catch {
        console.warn("[TELEGRAM_QRIS_PHOTO_FAILED]", order.orderId);
      }
    }
    if (!sentMessage) {
      sentMessage = await ctx.reply(details + `\n\nGambar QRIS belum dapat dikirim. <a href="${escapeHtml(checkoutUrl)}">Buka halaman pembayaran untuk pesanan ini</a>.`, {
        parse_mode: "HTML", reply_markup: keyboard,
      });
    }
    const sentMessageId = sentMessage.message_id;

    if (sentMessageId) {
      await updatePaths({
        [`orders/${order.orderId}/telegramMessageId`]: sentMessageId,
      });
    }
  } catch (err: unknown) {
    console.error("[TELEGRAM_BUY_ERROR]", err);
    let errorMsg = "❌ Terjadi kendala saat membuat pesanan. Silakan coba lagi nanti.";

    if (err instanceof Error) {
      if (err.message === "Produk tidak tersedia") {
        errorMsg = "❌ Produk tidak ditemukan atau sudah dinonaktifkan. Buka kembali katalog untuk memilih produk yang tersedia.";
      } else if (err.message === "STOK_HABIS" || err.message === "STOK_KURANG") {
        errorMsg = "❌ Maaf, stok produk tidak mencukupi untuk jumlah yang diminta.";
      } else if (err instanceof QrisgateError) {
        errorMsg = `❌ ${err.message}`;
      } else {
        errorMsg += " Jika checkout sempat dibuat, buka Pesanan Saya untuk melanjutkan pesanan yang sama.";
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
bot.callbackQuery(/^(?:prod:|prod_)([a-zA-Z0-9_-]+)$/, async (ctx) => {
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
bot.callbackQuery([
  /^buy:([a-zA-Z0-9_-]+)(?::(\d+))?$/,
  /^buy_([a-zA-Z0-9_-]+?)(?:_(\d+))?$/,
], async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Menyiapkan pembayaran..." });
  const productId = ctx.match[1];
  const quantity = ctx.match[2] ? parseInt(ctx.match[2], 10) : 1;
  const userId = String(ctx.from?.id);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
    return ctx.reply("Jumlah pembelian harus antara 1 dan 100 unit. Buka kembali katalog untuk memilih jumlah.", {
      reply_markup: new InlineKeyboard().text("« Kembali ke Katalog", "menu_catalog"),
    });
  }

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

  const isLicenseKey = product.type === "LICENSE_KEY" && !isCanvaInviteProduct(product);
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
  let order = await getOrderById(orderId);

  if (!order || order.telegramUserId !== String(ctx.from.id)) {
    return ctx.reply("⚠️ Pesanan tidak ditemukan.");
  }
  const payment = await getPaymentByOrderId(orderId);
  if (order.status === "PAYMENT_PENDING" && payment?.provider === "QRISGATE") {
    try {
      await syncQrisgateOrder(orderId);
      await processQrisgateFulfillmentForOrder(orderId);
      order = (await getOrderById(orderId)) || order;
    } catch {
      await ctx.reply("Status gateway belum dapat diperbarui. Status terakhir dari database ditampilkan di bawah; coba lagi sebentar.");
    }
  }

  if (["COMPLETED", "PAID", "FULFILLING"].includes(order.status)) {
    await ctx.reply(
      `✅ <b>Pembayaran #${order.orderId} Diterima!</b>\n\n${order.status === "COMPLETED" ? "Produk telah dikirimkan ke chat ini." : "Produk sedang disiapkan untuk dikirim ke chat ini."}`,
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
  } else if (order.status === "MANUAL_REVIEW") {
    await ctx.reply(`Pesanan #${orderId} sedang ditinjau admin. Hubungi ${process.env.SUPPORT_USERNAME || "@admin_toko"} dan sebutkan ID pesanan ini.`);
  } else {
    const keyboard = new InlineKeyboard().text("🔄 Cek Lagi", `chk_${order.orderId}`);
    if (payment?.checkoutUrl && payment.expiresAt > Date.now()) keyboard.row().url("🔗 Halaman Pembayaran", payment.checkoutUrl);
    await ctx.reply(
      `⏳ <b>Pesanan #${order.orderId}</b>\n\nStatus database: <b>MENUNGGU KONFIRMASI PEMBAYARAN</b>\nTotal tepat: Rp${payment?.totalAmount ?? order.amount}\n\n${Date.now() >= order.expiresAt ? "Batas pembayaran telah lewat. Jangan gunakan instruksi pembayaran lama; hubungi admin jika sudah membayar." : payment?.paymentMethod === "QRIS" ? "Gunakan QRIS yang sudah dikirim di chat ini. Bayar nominal tepat termasuk kode unik." : "Bayar nominal tepat termasuk kode unik di halaman QRISGate."}`,
      {
        parse_mode: "HTML",
        reply_markup: keyboard,
      }
    );
  }
});

// Callback: Cancel Order (cnl_<orderId>)
bot.callbackQuery(/^cnl_(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: "Membatalkan pesanan..." });
  const orderId = ctx.match[1];
  const order = await getOrderById(orderId);

  if (!order || order.telegramUserId !== String(ctx.from.id) || order.status !== "PAYMENT_PENDING") {
    return ctx.reply("⚠️ Pesanan tidak dapat dibatalkan.");
  }
  if ((await getPaymentByOrderId(orderId))?.provider === "QRISGATE") {
    return ctx.reply("Tautan QRISGate masih aktif. Tunggu kedaluwarsa agar pembayaran yang masuk tidak kehilangan pesanan terkait.");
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
