# Integrasi QRISGate untuk bot Telegram

Implementasi mengikuti [API Reference](https://qrisgate.web.id/docs) dan
[Panduan Integrasi](https://qrisgate.web.id/integrations), dibaca 24 November 2026.

## Alur pembayaran

1. Pembeli memilih produk dan jumlah melalui Telegram. `checkoutForTelegramUser`
   membaca harga Firebase, menghitung total integer, membuat external order ID
   acak 128-bit, dan mereservasi stok.
2. Untuk pembelian dari bot Telegram, server memanggil `POST /api/v1/transactions`
   dengan Bearer API key, `payment_method: QRIS`, dan `include_qr_image: true`.
   QRISGate mengembalikan gambar PNG dari QR transaksi tersebut. Endpoint checkout
   pendamping admin tetap memakai `ANY` secara default; adapter mendukung transfer
   bank dan `bankCode` untuk integrasi server yang memerlukan rekening tertentu.
3. `payments/pay_<orderId>` menyimpan `externalOrderId`, `providerOrderId`
   (transaction ID QRISGate), `amount` (harga produk), `totalAmount` (nominal
   bayar termasuk kode unik), `uniqueCode`, `checkoutUrl`, `expiresAt`, dan
   status `PENDING`. Order memakai status proyek yang sudah ada: `PAYMENT_PENDING`.
   Metode pembayaran disimpan pada order agar retry memakai pilihan yang sama.
   PNG disimpan di `paymentMedia/<paymentId>`, terpisah dari record pembayaran
   yang dibaca worker setiap 3 detik.
4. Bot mengirim **foto QRIS langsung ke Telegram**, total tepat termasuk kode unik,
   waktu kedaluwarsa, dan tombol cek status. Pembeli dapat memindai atau menggunakan
   gambar tersimpan di aplikasi pembayaran. Tautan checkout tersedia sebagai
   cadangan jika PNG tidak tersedia atau Telegram menolak unggahan. Fallback memakai
   transaksi yang sama. QR tetap berasal dari QRISGate dan tidak dimodifikasi bot.
   Status pembeli tersedia lewat **Pesanan Saya → Cek Status Pembayaran**.
5. `POST /api/webhooks/qrisgate` memverifikasi signature terhadap byte mentah
   sebelum JSON diparse, mengecek timestamp ±300 detik, lalu menyimpan event
   secara transaksional di `qrisgateInbox/<sha256(eventId)>`. Event ID diambil
   dari `event_id` atau `X-QRISGate-Delivery-Id` (kontrak dokumentasi saat ini).
   Pengiriman ulang mendapat HTTP 200 tanpa menambahkan pekerjaan baru.
6. Worker memproses inbox. External order ID, transaction ID, dan nominal tepat
   harus cocok dengan data tersimpan. Perubahan `PAID`, `paidAt`, indeks order,
   dan job fulfillment disimpan dalam satu atomic multi-location update.
7. Worker mengirim konfirmasi beserta produk ke chat pemilik order melalui
   fulfillment yang ada: `PAID → FULFILLING → COMPLETED`.

**Perbedaan signature pada brief dan dokumentasi:** dokumentasi publik saat ini
memakai `HMAC-SHA256(timestamp + "." + rawBody, secret)`. Brief memakai
`HMAC-SHA256(rawBody, secret)`. Verifier menerima keduanya, termasuk prefix
opsional `sha256=`, dengan decoding hex ketat dan `timingSafeEqual`. Format
dokumentasi mengikat timestamp secara kriptografis; format body-only tetap
memeriksa timestamp header, tetapi timestamp tersebut tidak tercakup HMAC.
Idempotensi event dan lock per order berlaku untuk kedua format.

## Konfigurasi dan deployment

Isi environment server dari `.env.example`:

```dotenv
QRISGATE_BASE_URL=https://qrisgate.web.id
QRISGATE_API_KEY=
QRISGATE_WEBHOOK_SECRET=
```

Ambil nilainya dari Dashboard QRISGate → API Keys. Isi juga konfigurasi Firebase
Admin, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `BOT_USERNAME`, `APP_URL`,
dan `CRON_SECRET`. Jangan menambahkan prefix `NEXT_PUBLIC_` pada kredensial gateway.
Set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, dan
`FIREBASE_DATABASE_URL` di environment Production pada Vercel, lalu redeploy.
QRISGate mengarahkan pembeli ke `https://t.me/<BOT_USERNAME>` atau ke halaman utama
`APP_URL`. Jika keduanya kosong atau tidak valid, checkout tetap dibuat tanpa URL pengalihan.

Di dashboard QRISGate, set webhook publik menjadi:

```text
https://<domain-server>/api/webhooks/qrisgate
```

Aktifkan QRIS/rekening dan listener mutasi merchant sesuai panduan QRISGate.
Siapkan saldo kredit merchant atau langganan aktif. Aplikasi tidak menambahkan
biaya platform Rp100 ke tagihan pembeli: hanya `total_amount` dari QRISGate
yang ditampilkan, tanpa pembulatan.

Terapkan `database.rules.json` ke Firebase RTDB. Aturan ini tetap menolak akses
langsung klien dan menambahkan indeks `qrisgateInbox.processedAt` agar worker
hanya membaca maksimal 100 event yang belum diproses per tick.

Untuk menerapkan rules dari folder proyek dengan kredensial Firebase Admin:

```powershell
npm run firebase:rules
```

Perintah ini memublikasikan `database.rules.json` ke Firebase pada environment
yang dipakai dan memverifikasi query inbox. Menyimpan file rules lokal saja belum
mengubah rules di server Firebase. Error `Index not defined` pada `processedAt`
berarti rules aktif belum menyertakan indeks tersebut.

### Lokal

Gunakan Node.js 24 dan install dependency:

```powershell
npm ci
npm run dev
```

Di terminal kedua:

```powershell
npm run bot:dev
```

Mode ini menjalankan bot Telegram long polling **beserta payment worker**.
Untuk menguji webhook gateway, gunakan URL HTTPS publik yang diteruskan ke
server lokal, atau server staging. Webhook QRISGate tetap HTTP; long polling
Telegram hanya menggantikan webhook masuk dari Telegram.

### Produksi

Deploy aplikasi Next.js dan environment ke server/Vercel, lalu daftarkan webhook
Telegram lewat `npm run set-webhook`. Jalankan proses terpisah yang terus hidup:

```powershell
npm run payments:worker
```

Jalankan worker pada host Node.js 24 dengan environment Firebase, Telegram, dan
QRISGate yang sama. Perintah menerima `.env.local` bila tersedia; environment
host juga dapat digunakan. Worker tidak memerlukan `.next` atau koneksi webhook
Telegram lokal, tetapi memerlukan source `src`, `tsconfig.json`, dan dependency
runtime. Gunakan supervisor/container restart policy agar proses hidup kembali
setelah host restart.

**Worker wajib untuk cadence polling 3 detik dan pengiriman async.** Timer dalam
request Vercel tidak dijadikan worker. `GET/POST /api/internal/reconcile` dengan
`Authorization: Bearer <CRON_SECRET>` juga dapat menjalankan satu tick sebagai
fallback operasional. Cron per menit memberi cadence per menit, sehingga tidak
menggantikan worker 3 detik. Endpoint internal menolak akses jika secret kosong.

## Fallback, kegagalan, dan pemulihan

- Worker mengecek transaksi `PENDING` setiap 3 detik memakai **transaction ID**
  gateway dan Bearer auth. Tick diserialkan agar tidak overlap; bila jaringan atau
  satu tick memakan lebih dari 3 detik, tick berikutnya berjalan setelah pekerjaan
  sebelumnya selesai. Webhook, polling, dan cek status admin berbagi lease per order.
- Endpoint status dapat menyamarkan `external_order_id` menjadi empat bullet dan
  empat karakter terakhir. Polling menerima format tersebut hanya jika order ID
  lengkap sudah terikat pada record pembayaran, transaction ID cocok persis dengan
  ID hasil create di server, suffix cocok, dan nominal tepat. Webhook tetap wajib
  membawa external order ID lengkap. Perbedaan transaction ID/nominal tetap masuk review.
- Pelepasan lease menangani nilai `null` awal dari cache transaksi Firebase agar
  lock milik worker sendiri tidak tertinggal sampai batas waktu 2 menit; lock yang
  sudah dimiliki worker lain tetap dipertahankan.
- Polling otomatis berhenti pada `min(expiresAt, createdAt + 15 menit)` setelah
  satu pemeriksaan terakhir. Jika worker sempat mati, pemeriksaan terakhir dilakukan
  saat worker hidup lagi. Webhook dan cek status manual tetap bisa dipakai sesudahnya.
- `402` menunjukkan kredit merchant habis, `400` menunjukkan validasi ditolak.
  Order yang pasti ditolak dibatalkan dan stok dilepas. `429` dicoba ulang dengan
  backoff terbatas dan menghormati `Retry-After`; worker menyimpan jadwal retry.
- Timeout/API error **tidak** dianggap pembayaran gagal. Stok tidak dilepas saat
  status tidak dapat dipastikan. Pesanan yang masih `PENDING` pada pemeriksaan akhir
  tetap menunggu konfirmasi; gunakan cek status admin bila gateway belum menyatakan
  `EXPIRED`. Ini menghindari pengiriman stok yang sama untuk pembayaran terlambat.
- Bila create transaksi timeout, worker mencoba kembali dengan external order ID
  yang sama (API create QRISGate idempoten). Pembeli dapat membuka **Pesanan Saya**
  lalu tombol cek status untuk menemukan tautan yang sudah dipulihkan. Order tanpa
  record pembayaran setelah batas waktunya ditandai `MANUAL_REVIEW`.
- Webhook tidak melakukan fulfillment atau memanggil gateway. Penyimpanan inbox
  diberi batas tunggu 3,5 detik; bila DB gagal/lambat, respons `503` meminta retry
  dari gateway. Signature/timestamp salah mendapat `401`; payload salah `400`.
- Nominal/identitas transaksi berbeda masuk `MANUAL_REVIEW` tanpa pengiriman produk.
  Event expired/pending yang datang belakangan tidak menurunkan order yang sudah lunas.
- Pembayaran setelah order dibatalkan/expired dicatat sebagai lunas tetapi order
  masuk `MANUAL_REVIEW`, karena stoknya bisa sudah dialokasikan ke pembeli lain.
- Pembatalan lokal untuk QRISGate yang aktif ditolak. Dokumentasi belum menetapkan
  API cancel gateway; tautan lama tidak boleh tetap bisa dibayar setelah stok dilepas.
- Fulfillment gagal diarahkan ke admin untuk retry. Pengiriman Telegram yang terputus
  dengan hasil ambigu diarahkan ke review setelah lease habis, tanpa resend otomatis.
  Pengiriman pesan Telegram tidak memiliki transaksi atomik bersama Firebase.
- QRISGate adalah satu-satunya provider pembayaran aplikasi.

## Endpoint checkout pendamping admin

Bot memanggil service checkout langsung dari update Telegram yang terautentikasi.
`POST /api/checkout` disediakan untuk pembuatan checkout oleh admin yang sudah login;
endpoint ini tidak mempercayai identitas chat yang dikirim browser publik.
Pembeli harus sudah pernah `/start` sehingga chat terdaftar di `/users`.

Request memakai cookie sesi admin yang sudah ada:

```json
{
  "telegramUserId": "123456789",
  "items": [{ "productId": "produk-anda", "quantity": 2 }]
}
```

Model proyek saat ini mendukung **satu produk per order, banyak unit**. Field harga
atau nominal dari browser ditolak. Respons `201` memuat `data.checkout_url`,
`external_order_id`, `transaction_id`, `total_amount`, `unique_code`, dan `expires_at`.
Endpoint mengembalikan tautan; admin dapat membagikannya kepada pembeli.

## Langkah pengujian end-to-end

1. Gunakan akun/produk staging dan kredensial merchant sendiri. Buat satu produk
   aktif dengan harga integer kecil dan stok uji; tipe TEXT memudahkan tes awal.
2. Jalankan server dan worker, atau `bot:dev`. Pastikan dashboard gateway memakai
   webhook HTTPS publik yang tepat dan listener merchant aktif.
3. Di Telegram, kirim `/start`, pilih produk, lalu jumlah. Pastikan bot mengirim
   foto QRIS dengan total **harga Firebase × jumlah + kode unik provider**, batas
   waktu, dan tombol cek status. Periksa `orders/<externalOrderId>`,
   `payments/pay_<externalOrderId>`, dan `paymentMedia/pay_<externalOrderId>` di Firebase.
4. Bayar tepat sesuai `totalAmount` sebelum kedaluwarsa. Pastikan inbox tersimpan,
   pembayaran menjadi `PAID` dengan `paidAt`, order menjadi `COMPLETED`, dan hanya
   satu konfirmasi beserta produk masuk ke chat pemilik order.
5. Buka **Pesanan Saya → Cek Status** dan admin **Daftar Pesanan → Detail → Cek
   Status Gateway**. Keduanya harus menunjukkan hasil yang konsisten. Periksa bahwa
   `providerOrderId` adalah transaction ID gateway, bukan external order ID.
6. Uji fallback di staging: buat order baru dengan tujuan webhook sengaja tidak
   tersedia, sementara worker tetap hidup. Bayar; polling harus memulihkan status
   dan mengirim produk. Pulihkan tujuan webhook setelah pengujian.
7. Buat order lain dan jangan bayar selama 15 menit. Pastikan polling berhenti;
   ketika gateway mengonfirmasi `EXPIRED`, order menjadi `PAYMENT_EXPIRED` dan
   stok `RESERVED` kembali tersedia. Gangguan API tidak boleh dianggap expired.
8. Jalankan tes otomatis di bawah untuk replay event, signature salah, byte body
   berubah, timestamp stale/future, nominal salah, deduplikasi konkuren, 400/402/429,
   penghentian polling, pengiriman PNG tanpa perubahan, serta fallback ketika foto
   gagal diunggah. Tes menggunakan database/gateway/Telegram tiruan,
   sehingga tidak membuat tagihan atau mengirim pesan sungguhan.

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

Transaksi nyata dan pengiriman Telegram produksi harus divalidasi dengan kredensial
merchant pada langkah di atas; keberhasilan tes lokal bukan bukti pembayaran live.

## File implementasi

- `.env.example`, `package.json`, `package-lock.json`, `database.rules.json`
- `src/lib/payment/qrisgate.ts`, `src/lib/payment/worker.ts`
- `src/lib/firebase/rtdb.ts`, `src/types/database.ts`
- `src/lib/services/paymentService.ts`, `src/lib/services/qrisgateService.ts`
- `src/lib/services/reconciliationService.ts`, `src/lib/services/orderService.ts`
- `src/lib/services/fulfillmentService.ts`, `src/lib/telegram/bot.ts`
- `src/lib/telegram/qrImage.ts`
- `src/scripts/paymentWorker.ts`, `src/scripts/devBot.ts`, `src/scripts/setWebhook.ts`
- `src/scripts/setFirebaseRules.ts`
- `src/app/api/checkout/route.ts`, `src/app/api/webhooks/qrisgate/route.ts`
- `src/app/api/internal/reconcile/route.ts`
- `src/app/api/telegram/webhook/route.ts`
- `src/app/api/admin/orders/[orderId]/route.ts`
- `src/app/api/admin/orders/[orderId]/check-status/route.ts`
- `src/app/admin/orders/page.tsx`
- `src/__tests__/qrisgate.test.ts`, `src/__tests__/qrisgate-flow.test.ts`
- `src/__tests__/order.test.ts`, `src/__tests__/telegram.test.ts`
- `src/__tests__/telegram-checkout.test.ts`, `src/__tests__/fixtures/qrImage.ts`
- `docs/QRISGATE.md`, `docs/RUNBOOK.md`
