import { bot } from "../lib/telegram/bot";

async function setWebhook() {
  const appUrl = process.env.APP_URL;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) {
    console.error("TELEGRAM_WEBHOOK_SECRET wajib diisi sebelum mendaftarkan webhook.");
    process.exit(1);
  }

  if (!appUrl || appUrl.includes("localhost")) {
    console.error("❌ Silakan tentukan APP_URL dengan domain produksi Vercel Anda (misal: https://your-app.vercel.app)");
    process.exit(1);
  }

  const webhookUrl = `${appUrl.replace(/\/$/, "")}/api/telegram/webhook`;
  console.log(`📡 Mendaftarkan Webhook Telegram ke: ${webhookUrl}...`);

  try {
    await bot.api.setWebhook(webhookUrl, {
      secret_token: secret || undefined,
      drop_pending_updates: false,
    });
    const info = await bot.api.getWebhookInfo();
    console.log("✅ Webhook Telegram berhasil didaftarkan ke Vercel!");
    console.log("URL:", info.url);
    console.log("Pending updates:", info.pending_update_count);
  } catch (error) {
    console.error("❌ Gagal mendaftarkan webhook:", error);
  }
}

setWebhook();
