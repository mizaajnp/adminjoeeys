# 📖 Telegram AutoStore Operational Runbook & Production Guide

Buku panduan operasional toko, penanganan kendala, dan prosedur darurat untuk sistem **Telegram AutoStore (Next.js + Firebase RTDB + Midtrans QRIS Dinamis + grammY)**.

---

## 1. Arsitektur & Alur Kerja Singkat

```
[Buyer di Telegram] ──(Katalog / Beli)──> [Telegram Bot API] ──(Webhook)──> [Next.js Serverless (/api/telegram/webhook)]
                                                                               │
                                                                               ├── (1. Kunci Stok via RTDB Transaction)
                                                                               ├── (2. Generate QRIS via Midtrans Core API)
                                                                               └── (3. Kirim Gambar QRIS ke Chat Buyer)
                                                                                            │
[Midtrans Payment Provider] ──(Webhook Settlement)──> [Next.js /api/webhooks/midtrans] ──────┘
                                                             │
                                                             ├── (1. Verifikasi Signature & Idempotency)
                                                             ├── (2. Tandai Order PAID)
                                                             ├── (3. Ubah Status Stok Jadi SOLD)
                                                             └── (4. Kirim Akun/Lisensi Otomatis ke Telegram Buyer)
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
3. Buka **Detail** $\rightarrow$ Klik tombol **🔄 Cek Status Midtrans (Sync)**.
4. Jika Midtrans mengonfirmasi status `SETTLEMENT`:
   - Sistem akan otomatis mengubah order menjadi `PAID` dan langsung mengirim produk ke chat Telegram pembeli.
5. Jika status fulfillment `FAILED` (misal bot sempat diblokir oleh user):
   - Klik tombol **⚡ Retry Pengiriman Produk**.
   - Jika masih gagal, salin payload dari detail order dan kirimkan manual ke pembeli.

### 3.2 Stok status `RESERVED` terlalu lama
- Sistem memiliki endpoint rekonsiliasi otomatis (`/api/internal/reconcile`) yang dipanggil secara berkala via Vercel Cron.
- Pesanan yang melewati batas waktu 15 menit dan belum dibayar akan otomatis diubah statusnya menjadi `PAYMENT_EXPIRED`, dan stok `RESERVED` otomatis dikembalikan ke `AVAILABLE`.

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

### 4.2 Server Key Midtrans Bocor
1. Masuk ke Dashboard Midtrans $\rightarrow$ *Settings* $\rightarrow$ *Access Keys*.
2. Lakukan pergantian/regenerasi Server Key.
3. Update `MIDTRANS_SERVER_KEY` di Vercel.
4. Redeploy aplikasi.

### 4.3 Firebase Service Account Bocor
1. Buka Firebase Console $\rightarrow$ *Project Settings* $\rightarrow$ *Service accounts*.
2. Buat private key baru dan hapus (*delete*) private key yang lama.
3. Update `FIREBASE_PRIVATE_KEY` dan `FIREBASE_CLIENT_EMAIL` di Vercel.
4. Redeploy aplikasi.

---

## 5. Checklist Go-Live Production
- [ ] Environment variables lengkap di Vercel Settings.
- [ ] Database Security Rules di Firebase Realtime Database disetel ke `".read": false, ".write": false`.
- [ ] Midtrans Production Server Key terpasang (`MIDTRANS_IS_PRODUCTION=true`).
- [ ] Midtrans Notification URL disetel ke `https://domain-anda.vercel.app/api/webhooks/midtrans`.
- [ ] Telegram Webhook disetel ke `https://domain-anda.vercel.app/api/telegram/webhook` dengan `secret_token`.
- [ ] Akun owner terdaftar di `/admins/{uid}`.
- [ ] Minimal 1 produk aktif dengan stok tersedia di Web Admin.
- [ ] Lakukan 1x transaksi nyata bernilai kecil (misal Rp1.000 - Rp10.000) untuk memverifikasi QRIS dan pengiriman instan.
