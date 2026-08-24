import { bot } from "../lib/telegram/bot";
import { reconcilePendingOrders } from "../lib/services/reconciliationService";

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

    // 3. Start Background Auto-Expire & Reconciliation Worker (Every 60s)
    setInterval(async () => {
      try {
        const res = await reconcilePendingOrders();
        if (res.expiredCount > 0 || res.settledCount > 0) {
          console.log(
            `[AUTO_RECONCILE] ${res.expiredCount} order expired (stok dikembalikan), ${res.settledCount} order terbayar diproses.`
          );
        }
      } catch (cronErr) {
        console.error("[AUTO_RECONCILE_ERROR]", cronErr);
      }
    }, 60 * 1000);

    // 4. Start receiving updates
    await bot.start({
      onStart: () => {
        console.log("🚀 Bot siap merespons chat secara instan & background auto-expire aktif!");
      },
    });
  } catch (error) {
    console.error("❌ Gagal menjalankan bot:", error);
  }
}

runLocalBot();
