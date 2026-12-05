# 📖 Telegram AutoStore Operational Runbook & Production Guide

> Pembayaran menggunakan QRISGate dan worker terpisah dengan polling 3 detik.
> Ikuti [panduan QRISGate](QRISGATE.md) untuk konfigurasi dan pengujian end-to-end.

Buku panduan operasional toko, penanganan kendala, dan prosedur darurat untuk sistem **Telegram AutoStore (Next.js + Firebase RTDB + QRISGate + grammY)**.

---

## 1. Arsitektur & Alur Kerja Singkat

```
[Buyer di Telegram] ──(Katalog / Beli)──> [Telegram Bot API] ──(Webhook)──> [Next.js Serverless (/api/telegram/webhook)]
                                                                               │
                                                                               ├── (1. Kunci Stok via RTDB Transaction)
                                                                               ├── (2. Buat transaksi QRISGate)
                                                                               └── (3. Kirim foto QRIS + nominal tepat ke Telegram)
                                                                                            │
[QRISGate] ──(Webhook payment.paid)──> [Next.js /api/webhooks/qrisgate] ────────────────────┘
                                                             │
                                                             ├── (1. Verifikasi Signature & Idempotency)
                                                             └── (2. Simpan inbox, balas cepat HTTP 200)

[Payment worker] ──(Inbox + polling status 3 detik)──> [Order PAID + job fulfillment]
                                                             ├── (1. Ubah status stok jadi SOLD)
                                                             └── (2. Kirim konfirmasi dan produk ke Telegram)
```

---

## 2. Operasional Harian Toko (Melalui Web Admin)

Owner tidak perlu membuka Firebase Console untuk mengelola toko. Seluruh operasional dilakukan melalui halaman **Web Admin**:

### A. Mengelola Produk (`/admin/products`)
1. Buka menu **Katalog Produk**.
2. Klik **+ Tambah Produk Baru**.
3. Masukkan **Nama Produk**, **Harga (IDR)**, dan **Tipe Produk**:
   - `LICENSE_KEY`: Untuk akun/kunci lisensi unik per pembeli.
   - `TEXT`: Untuk panduan teks/link akses yang sama bagi semua pembeli.
   - `TELEGRAM_FILE`: Untuk file/dokumen Telegram.
4. Klik **Simpan Produk**.

### B. Mengisi & Mengelola Stok (`/admin/inventory`)
1. Buka menu **Stok / Inventory**.
2. Pilih produk yang ingin diisi stoknya pada dropdown atas.
3. Buka tab **+ Bulk Paste Stok** atau **Upload File (.txt/.csv)**.
4. Tempelkan daftar akun (1 baris = 1 akun, misal: `email:password`).
5. Klik **🔍 Cek & Pratinjau Duplikat** $\rightarrow$ Sistem otomatis menyaring akun yang sudah pernah dimasukkan sebelumnya.
6. Klik **💾 Simpan Stok ke Database**.
7. Data tersimpan dengan enkripsi masking (contoh: `us***@gmail.com | ********`) untuk menjaga kerahasiaan.

### C. Memantau Pesanan & Transaksi (`/admin/orders`)
1. Buka menu **Daftar Pesanan**.
2. Anda dapat memfilter status pesanan (`PAYMENT_PENDING`, `PAID`, `COMPLETED`, `PAYMENT_EXPIRED`, `CANCELLED`).
3. Klik tombol **Detail** pada pesanan apa saja untuk melihat riwayat waktu, stock ID terkait, dan status pengiriman produk.

---

## 3. Penanganan Kendala Operasional (Troubleshooting)

### 3.1 Pembeli mengaku sudah bayar, tetapi produk belum terkirim
1. Buka menu **Daftar Pesanan** (`/admin/orders`).
2. Cari pesanan berdasarkan **Order ID** pembeli.
3. Buka **Detail** $\rightarrow$ Klik tombol **🔄 Cek Status Gateway (Sync)**.
4. Jika QRISGate mengonfirmasi status `PAID` dengan identitas dan nominal yang cocok:
   - Sistem menyimpan order `PAID` dan job pengiriman produk. Pastikan payment worker aktif untuk mengirim produk ke Telegram.
5. Jika status fulfillment `FAILED` (misal bot sempat diblokir oleh user):
   - Klik tombol **⚡ Retry Pengiriman Produk**.
   - Jika masih gagal, salin payload dari detail order dan kirimkan manual ke pembeli.

### 3.2 Stok status `RESERVED` terlalu lama
- Jalankan `npm run payments:worker` pada host yang terus hidup untuk inbox, polling 3 detik, dan pengiriman produk. Endpoint `/api/internal/reconcile` dengan `CRON_SECRET` menyediakan satu tick cadangan; cron per menit tidak menggantikan worker 3 detik.
- Ketika QRISGate mengonfirmasi `EXPIRED`, order menjadi `PAYMENT_EXPIRED` dan stok `RESERVED` dikembalikan ke `AVAILABLE`. Gangguan API tidak dianggap pembayaran gagal.

### 3.3 Laporan pembeli menerima duplikat produk
- Sistem menggunakan proteksi atomic transaction (`runTransaction`) dan payload hash (SHA-256) sehingga secara sistem satu baris stok **hanya dapat dikirimkan ke 1 pembeli**.
- Buka detail order untuk memverifikasi `stockId` dan waktu pengiriman yang tercatat di audit log.

---

## 4. Prosedur Darurat & Rotasi Kredensial

### 4.1 Token Telegram Bot Bocor
1. Buka [@BotFather](https://t.me/BotFather) $\rightarrow$ Pilih bot Anda $\rightarrow$ Pilih **Revoke token**.
2. Salin token baru.
3. Update environment variable `TELEGRAM_BOT_TOKEN` di dashboard Vercel / `.env.local`.
4. Redeploy aplikasi di Vercel.
5. Daftarkan webhook baru via URL: `https://api.telegram.org/bot<TOKEN_BARU>/setWebhook?url=https://domain-anda.vercel.app/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>`.

### 4.2 Kredensial QRISGate Bocor
1. Rotasi kredensial gateway pada akun merchant.
2. Update `QRISGATE_API_KEY` dan/atau `QRISGATE_WEBHOOK_SECRET` pada server dan payment worker.
3. Redeploy aplikasi dan restart worker dengan environment terbaru.

### 4.3 Firebase Service Account Bocor
1. Buka Firebase Console $\rightarrow$ *Project Settings* $\rightarrow$ *Service accounts*.
2. Buat private key baru dan hapus (*delete*) private key yang lama.
3. Update `FIREBASE_PRIVATE_KEY` dan `FIREBASE_CLIENT_EMAIL` di Vercel.
4. Redeploy aplikasi.

---

## 5. Checklist Go-Live Production
- [ ] Environment variables lengkap di Vercel Settings.
- [ ] Database Security Rules di Firebase Realtime Database disetel ke `".read": false, ".write": false`.
- [ ] `QRISGATE_BASE_URL`, `QRISGATE_API_KEY`, dan `QRISGATE_WEBHOOK_SECRET` terpasang di server.
- [ ] Webhook QRISGate disetel ke `https://domain-anda.vercel.app/api/webhooks/qrisgate`.
- [ ] Saldo kredit merchant atau langganan QRISGate aktif.
- [ ] Payment worker terus berjalan dengan environment yang sama.
- [ ] Telegram Webhook disetel ke `https://domain-anda.vercel.app/api/telegram/webhook` dengan `secret_token`.
- [ ] Akun owner terdaftar di `/admins/{uid}`.
- [ ] Minimal 1 produk aktif dengan stok tersedia di Web Admin.
- [ ] Lakukan 1x transaksi nyata bernilai kecil (misal Rp1.000 - Rp10.000) untuk memverifikasi QRIS dan pengiriman instan.
