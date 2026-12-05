import { bot } from "../lib/telegram/bot";
import { startPaymentWorker } from "../lib/payment/worker";

async function runLocalBot() {
  console.log("--------------------------------------------------");
  console.log("⚡ Memulai Telegram Bot dalam mode Polling (Lokal)...");

  try {
    // 1. Delete any existing webhook so polling works immediately
    await bot.api.deleteWebhook({ drop_pending_updates: false });
    console.log("✅ Webhook dinonaktifkan (beralih ke Long Polling)");

    // 2. Fetch bot info
    const me = await bot.api.getMe();
    console.log(`🤖 Bot Aktif: @${me.username} (${me.first_name})`);
    console.log("💬 Buka aplikasi Telegram Anda, cari @" + me.username + ", lalu kirim /start");
    console.log("--------------------------------------------------");

    // Local polling mode also runs the durable payment worker every 3 seconds.
    const stopWorker = startPaymentWorker();

    // 4. Start receiving updates
    try { await bot.start({
      onStart: () => {
        console.log("🚀 Bot siap merespons chat secara instan & background auto-expire aktif!");
      },
    }); } finally { await stopWorker(); }
  } catch (error) {
    console.error("❌ Gagal menjalankan bot:", error);
  }
}

runLocalBot();
