import { startPaymentWorker } from "../lib/payment/worker";
import { getAdminApp } from "../lib/firebase/admin";

if (!process.env.QRISGATE_API_KEY || !process.env.TELEGRAM_BOT_TOKEN || !process.env.FIREBASE_DATABASE_URL) {
  console.error("Worker membutuhkan QRISGATE_API_KEY, TELEGRAM_BOT_TOKEN, dan konfigurasi Firebase.");
  process.exit(1);
}
console.log("QRISGate worker aktif: inbox, polling 3 detik, dan pengiriman Telegram.");
const stop = startPaymentWorker();
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await stop();
    await getAdminApp().delete();
    process.exit(0);
  });
}
