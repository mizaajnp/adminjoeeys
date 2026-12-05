# FINAL PRD — Telegram AutoStore dengan QRIS Dinamis, Web Admin, Firebase RTDB & Vercel

> Arsip spesifikasi awal. Konfigurasi pembayaran yang berlaku hanya QRISGate; lihat [panduan saat ini](docs/QRISGATE.md). Referensi provider lain di bawah merupakan riwayat desain, bukan persyaratan deployment.

**Versi:** 2.0 Final  
**Tanggal:** 17 Agustus 2026  
**Status:** Ready for AI Coding Agent Execution  
**Target:** MVP production-ready untuk penjualan produk digital melalui Telegram Bot  
**Frontend + Backend:** Next.js + TypeScript  
**Hosting:** Vercel  
**Database:** Firebase Realtime Database  
**Authentication:** Firebase Authentication  
**Server SDK:** Firebase Admin SDK  
**Payment reference implementation:** Midtrans Core API + QRIS Dinamis  
**Telegram library:** grammY  
**Timezone:** Asia/Jakarta  
**Currency:** IDR  

---

# 0. Cara Menggunakan Dokumen Ini

Dokumen ini adalah **source of truth** implementasi. AI coding agent harus membaca dokumen ini sebelum mengubah kode.

## 0.1 Aturan kerja agent

1. Kerjakan fase implementasi secara berurutan.
2. Jangan melompati gate fase.
3. Sebelum coding, baca:
   - `README.md`
   - `docs/PRD.md`
   - `docs/IMPLEMENTATION_STATUS.md`
4. Setelah setiap task:
   - jalankan lint;
   - jalankan typecheck;
   - jalankan test terkait;
   - perbarui `docs/IMPLEMENTATION_STATUS.md`.
5. Jangan menyimpan secret asli di source code, commit, fixture test, screenshot, log, atau dokumentasi.
6. Jika secret production belum tersedia, gunakan sandbox/mock.
7. Jangan menganggap pembayaran sukses berdasarkan:
   - screenshot;
   - teks dari user;
   - QR sudah dipindai;
   - redirect browser;
   - callback frontend.
8. Produk hanya boleh diberikan setelah backend memverifikasi status pembayaran dari provider.
9. Semua payment webhook dan fulfillment harus **idempotent**.
10. Semua operasi stok yang berpotensi concurrent harus memakai **Firebase Realtime Database transaction**.
11. Browser admin tidak boleh mendapat akses langsung untuk memodifikasi order, payment, inventory sensitif, atau fulfillment melalui RTDB.
12. Akses database operasional dilakukan melalui server menggunakan Firebase Admin SDK.
13. Jangan menambah fitur di luar scope sebelum acceptance criteria MVP selesai.
14. Jika ada keputusan teknis minor yang belum ditentukan:
   - pilih solusi paling sederhana;
   - typed;
   - testable;
   - aman;
   - mudah dirawat;
   - kompatibel dengan Vercel serverless.

## 0.2 Label ownership

- **[AGENT]** — dikerjakan AI coding agent.
- **[OWNER]** — harus disiapkan pemilik toko.
- **[SHARED]** — agent membuat mekanisme, owner memberi credential/data dan melakukan verifikasi akhir.

---

# 1. Ringkasan Produk

Telegram AutoStore adalah sistem toko produk digital otomatis.

Pembeli melakukan seluruh proses pembelian melalui Telegram Bot:

1. membuka bot;
2. melihat katalog;
3. memilih produk;
4. membuat order;
5. menerima QRIS dinamis;
6. membayar nominal yang ditentukan;
7. sistem menerima notifikasi pembayaran;
8. backend memverifikasi pembayaran;
9. produk digital diberikan otomatis.

Pemilik toko mengelola:

- produk;
- harga;
- status produk;
- stok;
- order;
- payment status;
- fulfillment;
- audit log;

melalui **Web Admin** yang di-host di Vercel.

Telegram admin hanya digunakan untuk notifikasi operasional dan shortcut tertentu. Input stok utama dilakukan melalui website.

---

# 2. Goals

## 2.1 Business goals

- Menghilangkan pengecekan pembayaran manual.
- Menghilangkan pengiriman produk manual untuk transaksi normal.
- Mengurangi kesalahan pencocokan pembayaran dengan order.
- Menghindari satu stok unik terkirim ke lebih dari satu pembeli.
- Memberikan dashboard yang mudah digunakan owner.
- Menyediakan audit trail transaksi.
- Membuat fondasi yang mudah dikembangkan.

## 2.2 MVP goals

MVP dianggap berhasil jika:

- buyer dapat membeli produk sepenuhnya melalui Telegram;
- QRIS dinamis dibuat khusus per order;
- nominal pembayaran sesuai harga order;
- payment sukses terdeteksi otomatis;
- webhook palsu tidak dapat menyebabkan fulfillment;
- duplicate webhook tidak menyebabkan double delivery;
- stok unik tidak dapat direbut dua buyer;
- produk dikirim otomatis setelah payment verified;
- admin dapat login ke website;
- admin dapat membuat/edit produk;
- admin dapat memasukkan stok dari website;
- admin dapat bulk paste stok;
- admin dapat upload `.txt`/`.csv`;
- admin dapat melihat status stok;
- admin dapat melihat order;
- admin dapat retry fulfillment gagal;
- secret tidak terekspos ke browser.

---

# 3. Non-Goals MVP

Jangan implementasikan sebelum MVP stabil:

- multi-vendor marketplace;
- wallet/saldo internal;
- crypto payment;
- kartu kredit;
- subscription recurring;
- affiliate/referral;
- loyalty point;
- shipping barang fisik;
- marketplace public website penuh;
- mobile app;
- multi-store;
- multi-admin permission kompleks;
- coupon engine kompleks;
- auto-refund;
- QRIS static;
- parsing mutasi bank tidak resmi;
- OCR screenshot pembayaran;
- scraping aplikasi bank/e-wallet;
- long-running worker permanen;
- Redis wajib;
- PostgreSQL;
- Prisma;
- Docker sebagai syarat deployment.

---

# 4. Final Technology Stack

## 4.1 Application

- Next.js App Router
- TypeScript
- Node.js runtime
- React
- Tailwind CSS
- shadcn/ui atau komponen setara
- Zod
- grammY
- Vitest

## 4.2 Hosting

- Vercel
- Vercel Functions melalui Next.js Route Handlers

## 4.3 Firebase

- Firebase Realtime Database
- Firebase Authentication
- Firebase Admin SDK

## 4.4 Payment

Implementasi pertama:

- Midtrans Core API
- QRIS Dinamis
- Sandbox terlebih dahulu
- Production setelah semua gate lolos

Arsitektur payment harus memakai adapter:

```ts
interface PaymentProvider {
  createQrisPayment(
    input: CreatePaymentInput
  ): Promise<CreatePaymentResult>;

  verifyWebhook(
    input: ProviderWebhookInput
  ): Promise<VerifiedPaymentEvent>;

  getPaymentStatus(
    providerOrderId: string
  ): Promise<ProviderPaymentStatus>;

  expirePayment?(
    providerOrderId: string
  ): Promise<void>;
}
```

Implementasi awal:

```text
PaymentProvider
└── MidtransPaymentProvider
```

Future:

```text
PaymentProvider
├── MidtransPaymentProvider
└── XenditPaymentProvider
```

Domain order dan fulfillment **tidak boleh bergantung langsung** pada payload Midtrans.

---

# 5. High-Level Architecture

```mermaid
flowchart LR
    BUYER[Telegram Buyer] --> TG[Telegram Bot API]
    TG -->|HTTPS Webhook| TELEGRAM_ROUTE[Vercel /api/telegram/webhook]

    TELEGRAM_ROUTE --> APP[Next.js Server Domain]
    APP --> FIREBASE[(Firebase Realtime Database)]
    APP --> PAYMENT[Payment Provider Adapter]
    PAYMENT --> MIDTRANS[Midtrans]

    MIDTRANS -->|HTTPS Webhook| PAYMENT_ROUTE[Vercel /api/webhooks/midtrans]
    PAYMENT_ROUTE --> APP
    APP -->|Get Status| MIDTRANS

    ADMIN[Admin Browser] --> WEB[Next.js Web Admin]
    WEB --> AUTH[Firebase Authentication]
    WEB --> ADMIN_API[Vercel Admin API]
    ADMIN_API --> FIREBASE

    APP --> TG
```

## 5.1 Arsitektur deployment

```text
Vercel Project
│
├── Next.js Web Admin
│   ├── /admin/login
│   ├── /admin
│   ├── /admin/products
│   ├── /admin/inventory
│   └── /admin/orders
│
├── API Routes
│   ├── /api/telegram/webhook
│   ├── /api/webhooks/midtrans
│   ├── /api/auth/session
│   ├── /api/auth/logout
│   ├── /api/admin/*
│   ├── /api/orders/*
│   └── /api/internal/*
│
└── Server libraries
    ├── Firebase Admin
    ├── Telegram
    ├── Payment
    ├── Inventory
    ├── Order
    └── Fulfillment
```

---

# 6. Core Design Principles

1. Payment provider webhook adalah trigger utama update pembayaran.
2. Get Status API provider digunakan sebagai verification/reconciliation.
3. Payment success harus diverifikasi server-side.
4. Inventory reservation memakai RTDB transaction.
5. Order state transition harus tervalidasi.
6. Fulfillment harus idempotent.
7. Satu order hanya boleh punya satu successful fulfillment.
8. Secret hanya boleh tersedia server-side.
9. Admin UI tidak boleh memodifikasi data sensitif langsung dari browser.
10. Semua timestamp disimpan sebagai Unix epoch milliseconds atau ISO UTC secara konsisten.
11. Tampilan waktu dikonversi ke `Asia/Jakarta`.
12. Harga disimpan sebagai integer rupiah.
13. Jangan menggunakan floating point untuk nominal transaksi.
14. Setiap operasi kritis menghasilkan audit log.
15. Semua fungsi serverless harus stateless; state disimpan di Firebase.

---

# 7. User Roles

## 7.1 Buyer

Buyer diidentifikasi minimal dari:

- `telegramUserId`;
- username jika tersedia;
- first name jika tersedia.

Buyer dapat:

- `/start`;
- melihat katalog;
- melihat detail;
- membeli produk;
- menerima QRIS;
- cek status order;
- melihat riwayat order sendiri;
- menerima produk;
- menghubungi support.

Buyer tidak dapat:

- melihat order user lain;
- melihat raw inventory;
- melihat admin;
- menentukan nominal pembayaran sendiri;
- memaksa status payment;
- memilih stock ID.

## 7.2 Admin

Admin menggunakan website `/admin`.

Admin dapat:

- login;
- dashboard;
- CRUD produk;
- aktif/nonaktif produk;
- melihat stock count;
- tambah stok satuan;
- bulk paste stok;
- upload `.txt`;
- upload `.csv`;
- lihat inventory;
- search/filter inventory;
- disable stok AVAILABLE;
- lihat import history;
- lihat orders;
- filter orders;
- lihat payment detail;
- melakukan provider status check;
- retry fulfillment;
- melihat audit log.

Admin **tidak boleh** mempunyai tombol sederhana `Mark as Paid`.

Manual payment override berada di luar MVP.

---

# 8. Product Types

MVP mendukung tiga tipe.

## 8.1 `LICENSE_KEY`

Produk dengan payload unik per pembeli.

Contoh:

```text
AAAA-BBBB-CCCC
```

atau:

```text
email@example.com|password123
```

Setiap inventory item hanya boleh terjual satu kali.

## 8.2 `TEXT`

Produk berupa teks statis yang sama untuk seluruh buyer.

Contoh:

- link akses;
- instruksi;
- kode promo shared;
- tutorial.

## 8.3 `TELEGRAM_FILE`

Produk berupa file Telegram.

Simpan:

```text
telegramFileId
```

dan gunakan ulang `file_id` saat fulfillment.

Jangan menyimpan file besar ke Realtime Database.

---

# 9. Buyer Telegram UX

## 9.1 `/start`

```text
👋 Selamat datang di {STORE_NAME}

Pilih menu:

[🛍 Katalog]
[📦 Pesanan Saya]
[💬 Bantuan]
```

## 9.2 Katalog

Setiap item menampilkan:

- nama;
- harga;
- ringkasan;
- tersedia/habis.

```text
🎮 Product A
Rp25.000

Instant delivery setelah pembayaran.

[Detail]
[Beli]
```

## 9.3 Detail produk

Tampilkan:

- nama;
- deskripsi;
- harga;
- jenis fulfillment secara generik;
- status stock;
- kebijakan singkat;
- beli;
- kembali.

## 9.4 Purchase flow

Ketika `Beli` ditekan:

1. validasi product active;
2. validasi harga;
3. jika `LICENSE_KEY`, reserve satu item;
4. generate internal order ID;
5. simpan order;
6. create dynamic QRIS;
7. simpan payment;
8. kirim QRIS ke Telegram;
9. tampilkan expiry.

Contoh:

```text
🧾 ORDER #TG-20260817-AB12CD

Produk: Netflix Premium
Total: Rp35.000
Status: Menunggu pembayaran

Berlaku sampai:
17 Agustus 2026 03:15 WIB

Scan QRIS menggunakan aplikasi yang mendukung QRIS.

Produk dikirim otomatis setelah pembayaran terverifikasi.

[🔄 Cek Status]
[❌ Batalkan]
```

## 9.5 Paid

```text
✅ Pembayaran berhasil

Order: #TG-20260817-AB12CD
Total: Rp35.000

Produk sedang dikirim otomatis…
```

Kemudian:

```text
✅ Produk berhasil dikirim.

Simpan data produk ini dengan aman.

[📦 Pesanan Saya]
[🛍 Belanja Lagi]
```

## 9.6 Expired

```text
⌛ Pembayaran sudah kedaluwarsa.

Order ini tidak dapat dibayar lagi.
Tidak ada produk yang dikirim.

[🔁 Buat Order Baru]
[🛍 Katalog]
```

QR expired tidak boleh digunakan kembali untuk order baru.

---

# 10. Internal State Machines

## 10.1 Order status

```text
CREATED
PAYMENT_PENDING
PAID
FULFILLING
COMPLETED
PAYMENT_EXPIRED
CANCELLED
MANUAL_REVIEW
```

Allowed transitions:

```text
CREATED
  -> PAYMENT_PENDING
  -> CANCELLED

PAYMENT_PENDING
  -> PAID
  -> PAYMENT_EXPIRED
  -> CANCELLED
  -> MANUAL_REVIEW

PAID
  -> FULFILLING
  -> MANUAL_REVIEW

FULFILLING
  -> COMPLETED
  -> MANUAL_REVIEW
```

`COMPLETED` adalah terminal normal state.

## 10.2 Payment status internal

```text
CREATED
PENDING
SETTLEMENT
EXPIRED
CANCELLED
DENIED
FAILED
REVIEW
```

Provider status harus dinormalisasi ke enum internal.

## 10.3 Inventory status

```text
AVAILABLE
RESERVED
SOLD
DISABLED
```

Transitions:

```text
AVAILABLE -> RESERVED
AVAILABLE -> DISABLED

RESERVED -> SOLD
RESERVED -> AVAILABLE

DISABLED -> AVAILABLE
```

`SOLD` tidak boleh kembali ke `AVAILABLE` melalui UI biasa.

## 10.4 Fulfillment status

```text
PENDING
PROCESSING
SENT
FAILED
MANUAL_REVIEW
```

---

# 11. Firebase Realtime Database Data Model

Data model harus dibuat berdasarkan pola baca karena RTDB adalah JSON tree.

## 11.1 Root structure

```text
/
├── config/
├── admins/
├── users/
├── products/
├── productStats/
├── inventory/
├── inventoryByStatus/
├── inventoryImports/
├── orders/
├── ordersByUser/
├── ordersByStatus/
├── payments/
├── paymentEvents/
├── fulfillments/
├── auditLogs/
└── systemLocks/
```

---

# 12. `/config`

Contoh:

```json
{
  "store": {
    "name": "MyStore",
    "supportUsername": "@support",
    "currency": "IDR",
    "timezone": "Asia/Jakarta"
  }
}
```

Store config sensitif tidak boleh dibaca publik secara langsung.

---

# 13. `/admins/{uid}`

```json
{
  "email": "admin@example.com",
  "role": "OWNER",
  "active": true,
  "createdAt": 1786900000000
}
```

MVP role:

```text
OWNER
```

Future:

```text
ADMIN
STAFF
VIEWER
```

---

# 14. `/users/{telegramUserId}`

```json
{
  "telegramUserId": "123456789",
  "username": "buyer",
  "firstName": "Buyer",
  "createdAt": 1786900000000,
  "lastSeenAt": 1786900000000
}
```

---

# 15. `/products/{productId}`

```json
{
  "name": "Netflix Premium 1 Bulan",
  "slug": "netflix-premium-1m",
  "description": "Akun private",
  "price": 35000,
  "type": "LICENSE_KEY",
  "active": true,
  "telegramFileId": null,
  "textPayload": null,
  "createdAt": 1786900000000,
  "updatedAt": 1786900000000
}
```

Rules domain:

- `price` integer >= 1;
- `name` tidak kosong;
- `type` enum valid;
- `TELEGRAM_FILE` membutuhkan `telegramFileId`;
- `TEXT` membutuhkan `textPayload`;
- `LICENSE_KEY` memakai inventory.

---

# 16. `/productStats/{productId}`

```json
{
  "available": 25,
  "reserved": 2,
  "sold": 144,
  "disabled": 1,
  "updatedAt": 1786900000000
}
```

Counters adalah denormalized convenience data.

Counters **tidak menjadi source of truth** jika terjadi mismatch.

Source of truth tetap node inventory.

---

# 17. `/inventory/{productId}/{stockId}`

```json
{
  "payload": "account@email.com|password123",
  "payloadHash": "sha256...",
  "status": "AVAILABLE",
  "orderId": null,
  "reservedAt": null,
  "soldAt": null,
  "disabledAt": null,
  "importBatchId": "imp_abc",
  "createdAt": 1786900000000,
  "updatedAt": 1786900000000
}
```

## 17.1 Security

Inventory payload adalah data sensitif.

Jangan:

- render seluruh payload di dashboard secara default;
- log payload;
- mengirim payload ke analytics;
- mengekspos via public API.

Inventory list default harus masking, misalnya:

```text
acc***@gmail.com | ********
```

Ada action explicit `Reveal` hanya untuk admin terautentikasi.

## 17.2 Duplicate detection

Gunakan normalized payload hash:

```text
trim
normalize line ending
optional lower-case hanya jika format produk memang case-insensitive
SHA-256
```

Jangan melakukan lower-case universal karena license key dapat case-sensitive.

Duplicate dicek minimal dalam product yang sama.

---

# 18. `/inventoryByStatus/{productId}/{status}/{stockId}`

Contoh:

```text
inventoryByStatus/
└── netflix-premium-1m/
    ├── AVAILABLE/
    │   ├── stk_a: true
    │   └── stk_b: true
    ├── RESERVED/
    └── SOLD/
```

Tujuan:

- pencarian stok tersedia lebih efisien;
- menghindari scan seluruh inventory.

Setiap perubahan inventory status harus memperbarui index secara konsisten.

Jika multi-location update digunakan, semua update index yang tidak memerlukan condition dapat dilakukan atomically.

Reservation final tetap harus diamankan oleh transaction pada item inventory.

---

# 19. Inventory Reservation Algorithm

Ini adalah bagian kritis.

## 19.1 Requirement

Jangan implementasikan:

```text
read AVAILABLE
then set RESERVED
```

tanpa transaction.

## 19.2 Algorithm

Saat buyer membeli `LICENSE_KEY`:

1. baca kandidat dari:
   `/inventoryByStatus/{productId}/AVAILABLE`;
2. ambil beberapa kandidat awal;
3. untuk setiap kandidat:
   - jalankan RTDB transaction pada:
     `/inventory/{productId}/{stockId}`;
4. transaction hanya sukses jika current status masih `AVAILABLE`;
5. ubah menjadi:
   - `RESERVED`;
   - `orderId`;
   - `reservedAt`;
   - `updatedAt`;
6. setelah berhasil:
   - hapus kandidat dari AVAILABLE index;
   - tambah ke RESERVED index;
   - update counter;
7. jika kandidat telah direbut transaksi lain:
   - coba kandidat berikutnya;
8. jika tidak ada:
   - tampilkan out-of-stock;
   - jangan create payment.

Pseudo-code:

```ts
const result = await stockRef.transaction((current) => {
  if (!current) return;
  if (current.status !== "AVAILABLE") return;

  return {
    ...current,
    status: "RESERVED",
    orderId,
    reservedAt: now,
    updatedAt: now,
  };
});

if (!result.committed) {
  // Try another stock candidate.
}
```

## 19.3 Concurrency invariant

Untuk setiap `stockId`:

```text
maximum one order may own RESERVED/SOLD stock.
```

---

# 20. Reservation Expiry

Stock reservation mengikuti payment expiry.

Jika payment:

```text
EXPIRED
CANCELLED
DENIED
FAILED
```

dan order belum paid:

```text
RESERVED -> AVAILABLE
```

dengan transaction yang memastikan:

```text
current.status == RESERVED
AND current.orderId == targetOrderId
```

Jangan release stock jika stock telah:

```text
SOLD
```

---

# 21. `/orders/{orderId}`

```json
{
  "orderId": "TG-20260817-AB12CD",
  "telegramUserId": "123456789",
  "productId": "netflix-premium-1m",
  "productNameSnapshot": "Netflix Premium 1 Bulan",
  "productTypeSnapshot": "LICENSE_KEY",
  "priceSnapshot": 35000,
  "amount": 35000,
  "status": "PAYMENT_PENDING",
  "stockId": "stk_123",
  "paymentId": "pay_123",
  "createdAt": 1786900000000,
  "expiresAt": 1786901800000,
  "paidAt": null,
  "completedAt": null
}
```

Gunakan snapshot data produk agar histori order tidak berubah ketika product diedit.

---

# 22. `/ordersByUser/{telegramUserId}/{orderId}`

```json
{
  "createdAt": 1786900000000,
  "status": "PAYMENT_PENDING"
}
```

Digunakan untuk fitur `Pesanan Saya`.

---

# 23. `/ordersByStatus/{status}/{orderId}`

Digunakan untuk admin filter.

Index ini harus diperbarui saat state transition.

---

# 24. `/payments/{paymentId}`

```json
{
  "paymentId": "pay_abc",
  "orderId": "TG-20260817-AB12CD",
  "provider": "MIDTRANS",
  "providerOrderId": "TG-20260817-AB12CD",
  "providerTransactionId": null,
  "amount": 35000,
  "status": "PENDING",
  "qrString": "...",
  "qrImageUrl": null,
  "expiresAt": 1786901800000,
  "createdAt": 1786900000000,
  "updatedAt": 1786900000000
}
```

Jangan menyimpan Server Key atau credential dalam node ini.

---

# 25. `/paymentEvents/{eventKey}`

Digunakan untuk idempotency/audit webhook.

```json
{
  "provider": "MIDTRANS",
  "providerTransactionId": "xxx",
  "orderId": "TG-...",
  "transactionStatus": "settlement",
  "signatureValid": true,
  "receivedAt": 1786900000000,
  "processedAt": 1786900000000,
  "result": "PAYMENT_VERIFIED"
}
```

`eventKey` harus deterministic jika provider menyediakan identifier unik.

Jika tidak, buat key berdasarkan hash dari field provider yang stabil.

Jangan menyimpan seluruh webhook raw jika mengandung data yang tidak diperlukan.

---

# 26. `/fulfillments/{orderId}`

```json
{
  "orderId": "TG-...",
  "status": "PENDING",
  "attempts": 0,
  "stockId": "stk_123",
  "lastAttemptAt": null,
  "telegramMessageId": null,
  "deliveredAt": null,
  "lastErrorCode": null,
  "createdAt": 1786900000000,
  "updatedAt": 1786900000000
}
```

Satu order hanya memiliki satu fulfillment record.

---

# 27. `/inventoryImports/{batchId}`

```json
{
  "batchId": "imp_abc",
  "productId": "netflix-premium-1m",
  "adminUid": "firebase-uid",
  "source": "BULK_PASTE",
  "detected": 100,
  "valid": 96,
  "duplicate": 3,
  "invalid": 1,
  "imported": 96,
  "createdAt": 1786900000000
}
```

Source enum:

```text
SINGLE
BULK_PASTE
TXT
CSV
```

---

# 28. `/auditLogs/{logId}`

```json
{
  "adminUid": "uid",
  "action": "INVENTORY_IMPORT",
  "targetType": "PRODUCT",
  "targetId": "netflix-premium-1m",
  "metadata": {
    "count": 96
  },
  "createdAt": 1786900000000
}
```

Audit actions minimal:

```text
ADMIN_LOGIN
ADMIN_LOGOUT
PRODUCT_CREATE
PRODUCT_UPDATE
PRODUCT_DISABLE
INVENTORY_ADD
INVENTORY_IMPORT
INVENTORY_DISABLE
INVENTORY_REENABLE
ORDER_STATUS_CHECK
FULFILLMENT_RETRY
```

---

# 29. Firebase Security Model

## 29.1 Browser

Browser hanya menggunakan Firebase Authentication untuk login.

Browser tidak boleh menulis langsung ke:

```text
/orders
/payments
/paymentEvents
/inventory
/fulfillments
/auditLogs
```

## 29.2 Server

Next.js server memakai Firebase Admin SDK.

Firebase Admin SDK credential disimpan di Vercel Environment Variables.

## 29.3 Realtime Database rules

Production rules default:

```json
{
  "rules": {
    ".read": false,
    ".write": false
  }
}
```

Karena business data diakses dari trusted server via Admin SDK.

Jika nanti ada kebutuhan client-side read tertentu, rules harus dibuka per-path dengan least privilege.

Jangan pernah production:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

---

# 30. Firebase Admin Initialization

Agent harus membuat singleton Firebase Admin initialization yang aman untuk serverless/hot reload.

Contoh struktur:

```text
src/lib/firebase/
├── admin-app.ts
├── admin-auth.ts
└── admin-db.ts
```

Requirements:

- tidak initialize app berkali-kali;
- handle multiline private key dari env;
- tidak import server module ke client bundle;
- `server-only` bila sesuai.

---

# 31. Admin Authentication

Gunakan:

- Firebase Authentication;
- email/password untuk MVP;
- Firebase Admin session cookie untuk server-side admin session.

## 31.1 Login flow

```text
Admin Browser
   ↓
Firebase Auth signInWithEmailAndPassword
   ↓
Firebase ID token
   ↓
POST /api/auth/session
   ↓
Admin SDK verify ID token
   ↓
check /admins/{uid}.active
   ↓
create secure session cookie
   ↓
browser receives httpOnly cookie
```

## 31.2 Session cookie

Cookie minimal:

```text
HttpOnly
Secure in production
SameSite=Lax atau Strict sesuai flow
Path=/
```

## 31.3 Route protection

Semua `/admin/*` protected kecuali:

```text
/admin/login
```

Server harus verify session cookie dan check admin node.

Jangan hanya mengandalkan hidden UI.

---

# 32. Web Admin — Pages

## 32.1 `/admin/login`

Fields:

- email;
- password;
- Login.

State:

- loading;
- invalid credential;
- account not admin;
- session error.

## 32.2 `/admin`

Dashboard cards:

```text
Revenue Today
Orders Today
Pending Payments
Fulfillment Failed
Available Stock
Low Stock Products
```

MVP revenue boleh dihitung dari completed/paid order query sederhana.

Jangan membuat analytics kompleks.

## 32.3 `/admin/products`

Table:

- Name
- Price
- Type
- Active
- Available Stock
- Updated
- Actions

Actions:

```text
Create
Edit
Enable
Disable
Inventory
```

## 32.4 `/admin/products/new`

Fields:

- Name
- Description
- Price
- Type
- Active
- Telegram file ID jika FILE
- Text payload jika TEXT

Validation server-side dengan Zod.

## 32.5 `/admin/products/{id}`

Edit product.

Perubahan harga hanya memengaruhi order baru.

Existing order memakai snapshot.

---

# 33. Web Admin — Inventory

## 33.1 Product inventory page

URL:

```text
/admin/products/{productId}/inventory
```

Header:

```text
Netflix Premium

Available: 27
Reserved: 1
Sold: 142
Disabled: 3

[+ Add Stock]
[Bulk Paste]
[Upload File]
```

## 33.2 Add single stock

Form:

```text
Stock Payload
[________________________]

[Add Stock]
```

Server:

1. trim input;
2. validate;
3. calculate hash;
4. reject duplicate;
5. create `stockId`;
6. status `AVAILABLE`;
7. update index/counter;
8. write audit log.

## 33.3 Bulk Paste

Textarea:

```text
akun1@email.com|pass1
akun2@email.com|pass2
akun3@email.com|pass3
```

Satu baris = satu item.

Preview wajib:

```text
Detected: 100
Valid: 96
Duplicates: 3
Invalid: 1

[Confirm Import]
[Cancel]
```

Import tidak boleh dilakukan saat preview.

Confirm menggunakan token/batch payload server-side agar user tidak dapat memodifikasi preview secara diam-diam.

## 33.4 Upload `.txt`

Rules:

- UTF-8;
- satu item per line;
- limit file size yang reasonable;
- blank lines diabaikan;
- line ending `CRLF` dan `LF` didukung.

## 33.5 Upload `.csv`

MVP format:

```csv
payload
account1@email.com|pass1
account2@email.com|pass2
```

Optional:

```csv
payload,note
```

`note` tidak wajib disimpan di MVP.

## 33.6 Inventory list

Columns:

- stock ID short;
- masked payload;
- status;
- order ID;
- created;
- reserved;
- sold;
- import batch;
- action.

Filters:

```text
AVAILABLE
RESERVED
SOLD
DISABLED
ALL
```

Search:

- stockId;
- optionally masked-safe search hash flow;
- orderId.

## 33.7 Reveal

Reveal raw payload:

- server authorization required;
- explicit click;
- audit event optional but recommended;
- jangan tampilkan semua raw payload sekaligus.

## 33.8 Disable

Hanya:

```text
AVAILABLE -> DISABLED
```

Tidak boleh disable:

```text
RESERVED
SOLD
```

## 33.9 Re-enable

Allowed:

```text
DISABLED -> AVAILABLE
```

dengan transaction.

---

# 34. Admin Orders

## 34.1 Orders list

URL:

```text
/admin/orders
```

Columns:

- Order ID
- User
- Product
- Amount
- Order status
- Payment status
- Fulfillment
- Created
- Actions

Filters:

```text
PAYMENT_PENDING
PAID
FULFILLING
COMPLETED
PAYMENT_EXPIRED
MANUAL_REVIEW
```

## 34.2 Order detail

Tampilkan:

- order snapshot;
- Telegram user;
- payment info;
- payment provider transaction ID;
- stock ID masked;
- fulfillment status;
- timestamps;
- audit/relevant event summary.

Actions:

```text
Check Provider Status
Retry Fulfillment
```

`Retry Fulfillment` hanya tersedia jika:

```text
order is paid
AND fulfillment != SENT
```

---

# 35. Telegram Bot Commands

MVP:

```text
/start
/catalog
/orders
/help
```

Callback buttons preferred untuk UX utama.

Admin notification optional:

```text
/payment_failed
/low_stock
```

tetapi admin control utama tetap website.

---

# 36. Telegram Webhook

Endpoint:

```text
POST /api/telegram/webhook
```

## 36.1 Security

Set Telegram webhook dengan:

```text
secret_token
```

Server harus verify header Telegram webhook secret.

Jika secret mismatch:

```text
401
```

atau:

```text
403
```

Jangan process payload.

## 36.2 Other requirements

- HTTPS production URL;
- validate update object;
- do not log bot token;
- avoid duplicate handling jika Telegram retry;
- callback handlers harus idempotent untuk action kritis.

---

# 37. Midtrans Dynamic QRIS

## 37.1 Create payment

Input minimal:

- provider order ID unik;
- gross amount;
- QRIS payment type;
- expiry sesuai konfigurasi provider.

Provider order ID disarankan sama dengan internal order ID jika format valid.

## 37.2 Payment create flow

```text
Buyer presses Buy
  ↓
Create/reserve stock
  ↓
Create order
  ↓
Call Midtrans charge
  ↓
Receive pending QRIS
  ↓
Persist payment
  ↓
Send QR to Telegram
```

Jika Midtrans create payment gagal:

1. order tidak boleh menjadi paid;
2. reservation harus di-release jika tidak ada payment aktif;
3. user mendapat pesan gagal;
4. error dicatat tanpa secret.

## 37.3 QR rendering

Backend dapat menerima QR string/provider action.

QR dikirim ke Telegram sebagai image.

Jangan menjadikan QR image sebagai source of truth.

---

# 38. Payment Webhook

Endpoint:

```text
POST /api/webhooks/midtrans
```

Webhook adalah internet-facing endpoint.

## 38.1 Processing algorithm

1. receive POST;
2. validate payload structure;
3. identify order;
4. verify notification/signature sesuai Midtrans;
5. cek order exists;
6. cek expected amount;
7. cek provider order ID;
8. lakukan Get Status ke Midtrans untuk critical success path;
9. bandingkan authoritative status;
10. normalize provider status;
11. idempotency check;
12. update payment;
13. update order;
14. bila paid:
    - mark stock SOLD;
    - invoke fulfillment;
15. persist event;
16. return success response.

## 38.2 Success condition

Fulfillment hanya boleh terjadi setelah hasil verifikasi final dianggap sukses menurut provider.

Contoh status sukses internal:

```text
SETTLEMENT
```

Jangan fulfill berdasarkan `pending`.

## 38.3 Amount check

Harus sesuai:

```text
provider amount == order.amount
```

Jika mismatch:

```text
MANUAL_REVIEW
```

dan jangan fulfillment.

## 38.4 Duplicate webhook

Webhook duplicate harus menghasilkan:

```text
no duplicate product delivery
```

Jika order sudah:

```text
COMPLETED
```

handler hanya melakukan safe acknowledgement/audit.

---

# 39. Buyer “Check Status”

Button:

```text
🔄 Cek Status
```

Flow:

1. load order milik user;
2. jika terminal, return current status;
3. call provider Get Status;
4. validate amount/order ID;
5. apply state transition;
6. jika paid dan belum fulfilled:
   - trigger fulfillment;
7. reply status.

Endpoint/handler ini menjadi secondary reconciliation path.

---

# 40. Inventory → SOLD

Ketika payment verified:

Transaction pada stock:

Condition:

```text
status == RESERVED
AND orderId == currentOrderId
```

Update:

```text
status = SOLD
soldAt = now
updatedAt = now
```

Jika kondisi gagal:

- jangan mengirim stok alternatif secara diam-diam;
- mark `MANUAL_REVIEW`;
- log critical invariant violation.

---

# 41. Fulfillment Engine

Implement server function:

```ts
fulfillOrder(orderId)
```

Requirements:

- idempotent;
- reload latest order;
- verify order `PAID/FULFILLING`;
- claim fulfillment atomically;
- do not process when `SENT`;
- increment attempt count;
- send Telegram;
- persist result.

## 41.1 Claim

Gunakan RTDB transaction pada:

```text
/fulfillments/{orderId}
```

Only one concurrent process dapat berubah:

```text
PENDING/FAILED -> PROCESSING
```

Jika sudah:

```text
PROCESSING
SENT
```

process lain tidak mengirim lagi.

## 41.2 LICENSE_KEY

Payload berasal dari:

```text
/inventory/{productId}/{stockId}
```

Required:

```text
status == SOLD
orderId == order.orderId
```

Kirim:

```text
✅ Produk Anda

{payload}

Order:
{orderId}
```

## 41.3 TEXT

Ambil `textPayload` snapshot atau product config sesuai design.

Sebaiknya snapshot fulfillment content pada order bila perubahan produk dapat menimbulkan histori berbeda.

## 41.4 TELEGRAM_FILE

Kirim melalui `telegramFileId`.

## 41.5 Success

After Telegram API success:

```text
fulfillment.status = SENT
fulfillment.telegramMessageId = ...
fulfillment.deliveredAt = now
order.status = COMPLETED
```

## 41.6 Failure

```text
fulfillment.status = FAILED
attempts += 1
lastErrorCode = normalized error
```

Jangan log raw payload/license key.

---

# 42. Retry Strategy di Vercel

Jangan membuat:

```ts
while (true) {
  processJobs();
}
```

Serverless tidak memiliki worker permanen.

MVP menggunakan multiple retry paths:

1. immediate attempt dari payment webhook;
2. buyer `Cek Status`;
3. admin `Retry Fulfillment`;
4. optional scheduled reconciliation;
5. payment/provider duplicate notification.

## 42.1 Scheduled reconciliation

Endpoint:

```text
GET /api/internal/reconcile
```

Protected dengan:

```text
CRON_SECRET
```

Tugas:

- pending order yang mendekati/lebih dari expiry;
- failed fulfillment;
- stale reservation;
- paid order without SENT fulfillment.

Jangan bergantung pada high-frequency cron jika Vercel plan yang digunakan tidak mendukung kebutuhan frekuensi.

Aplikasi harus tetap aman walau cron tidak berjalan.

Cron adalah recovery path, bukan satu-satunya payment processing path.

---

# 43. Reconciliation Rules

## 43.1 Pending payment

Jika order masih pending dan expiry lewat:

1. Get Status jika diperlukan;
2. bila provider paid → proses paid;
3. bila provider expired/cancelled → release stock;
4. update order/payment.

## 43.2 Paid without fulfillment

Jika:

```text
order.status = PAID/FULFILLING
fulfillment.status != SENT
```

retry fulfillment.

## 43.3 Stale reserved inventory

Jangan release hanya berdasarkan `reservedAt`.

Sebelum release:

- lookup order;
- lookup payment;
- bila ada uncertainty, provider status check;
- release hanya jika payment tidak sukses.

---

# 44. Admin API

Semua admin endpoint:

- verify session cookie;
- verify active admin;
- validate input;
- write audit log untuk mutation.

Suggested routes:

```text
POST   /api/auth/session
POST   /api/auth/logout

GET    /api/admin/dashboard

GET    /api/admin/products
POST   /api/admin/products
GET    /api/admin/products/{id}
PATCH  /api/admin/products/{id}

GET    /api/admin/products/{id}/inventory
POST   /api/admin/products/{id}/inventory
POST   /api/admin/products/{id}/inventory/preview
POST   /api/admin/products/{id}/inventory/import
POST   /api/admin/products/{id}/inventory/{stockId}/disable
POST   /api/admin/products/{id}/inventory/{stockId}/enable

GET    /api/admin/orders
GET    /api/admin/orders/{orderId}
POST   /api/admin/orders/{orderId}/check-payment
POST   /api/admin/orders/{orderId}/retry-fulfillment

GET    /api/admin/audit-logs
```

---

# 45. Public/Internal API

```text
GET  /api/health

POST /api/telegram/webhook
POST /api/webhooks/midtrans

GET  /api/internal/reconcile
```

`/api/internal/*` wajib protected.

---

# 46. Input Validation

Semua API route menggunakan Zod atau schema equivalent.

Validate:

- product name;
- price;
- enum;
- IDs;
- bulk stock lines;
- upload format;
- payment payload shape;
- callback data;
- order ownership.

Never trust:

- Telegram callback data;
- browser hidden field;
- query param;
- webhook body;
- CSV content.

---

# 47. Rate Limiting

MVP minimal rate-limit:

- admin login;
- inventory import;
- payment status check;
- Telegram buy action.

Jika tidak menggunakan external Redis, implementasi boleh sederhana serverless-friendly.

Untuk operasi critical, duplicate protection domain jauh lebih penting daripada hanya rate limit.

---

# 48. Logging

Gunakan structured logging.

Allowed examples:

```json
{
  "event": "payment_verified",
  "orderId": "TG-...",
  "provider": "MIDTRANS",
  "status": "SETTLEMENT"
}
```

Never log:

- Firebase private key;
- Midtrans Server Key;
- Telegram bot token;
- Telegram webhook secret;
- CRON secret;
- Firebase session cookie;
- password admin;
- full license key/account credential;
- raw authorization header.

---

# 49. Environment Variables

## 49.1 Firebase server

```text
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
FIREBASE_DATABASE_URL=
```

## 49.2 Firebase browser config

Only public Firebase web config fields that are designed for client use may use:

```text
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=
```

Do not put service account data in `NEXT_PUBLIC_*`.

## 49.3 Telegram

```text
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
```

## 49.4 QRISGate

Konfigurasi server yang berlaku: lihat [panduan QRISGate](docs/QRISGATE.md).

```text
QRISGATE_BASE_URL=https://qrisgate.web.id
QRISGATE_API_KEY=
QRISGATE_WEBHOOK_SECRET=
```

Seluruh kredensial gateway hanya digunakan di server.

## 49.5 App

```text
APP_URL=
STORE_NAME=
SESSION_COOKIE_NAME=store_session
CRON_SECRET=
```

---

# 50. Suggested Repository Structure

```text
/
├── app/
│   ├── admin/
│   │   ├── login/
│   │   │   └── page.tsx
│   │   ├── products/
│   │   │   ├── page.tsx
│   │   │   ├── new/
│   │   │   │   └── page.tsx
│   │   │   └── [productId]/
│   │   │       ├── page.tsx
│   │   │       └── inventory/
│   │   │           └── page.tsx
│   │   ├── orders/
│   │   │   ├── page.tsx
│   │   │   └── [orderId]/
│   │   │       └── page.tsx
│   │   ├── audit/
│   │   │   └── page.tsx
│   │   ├── layout.tsx
│   │   └── page.tsx
│   │
│   └── api/
│       ├── auth/
│       │   ├── session/
│       │   │   └── route.ts
│       │   └── logout/
│       │       └── route.ts
│       ├── telegram/
│       │   └── webhook/
│       │       └── route.ts
│       ├── webhooks/
│       │   └── midtrans/
│       │       └── route.ts
│       ├── admin/
│       │   ├── products/
│       │   ├── inventory/
│       │   ├── orders/
│       │   └── audit/
│       ├── internal/
│       │   └── reconcile/
│       │       └── route.ts
│       └── health/
│           └── route.ts
│
├── src/
│   ├── bot/
│   │   ├── bot.ts
│   │   ├── handlers/
│   │   ├── keyboards/
│   │   └── messages/
│   │
│   ├── domain/
│   │   ├── order/
│   │   ├── payment/
│   │   ├── inventory/
│   │   └── fulfillment/
│   │
│   ├── lib/
│   │   ├── firebase/
│   │   │   ├── admin-app.ts
│   │   │   ├── admin-auth.ts
│   │   │   ├── admin-db.ts
│   │   │   └── client.ts
│   │   ├── telegram/
│   │   ├── payment/
│   │   │   ├── payment-provider.ts
│   │   │   └── midtrans.ts
│   │   ├── auth/
│   │   ├── validation/
│   │   └── logger/
│   │
│   ├── services/
│   │   ├── products.ts
│   │   ├── inventory.ts
│   │   ├── orders.ts
│   │   ├── payments.ts
│   │   ├── fulfillments.ts
│   │   └── reconciliation.ts
│   │
│   └── types/
│
├── docs/
│   ├── PRD.md
│   ├── IMPLEMENTATION_STATUS.md
│   └── RUNBOOK.md
│
├── firebase.database.rules.json
├── vercel.json
├── .env.example
├── .gitignore
└── README.md
```

---

# 51. Error Handling

## 51.1 Firebase unavailable

- return safe error;
- do not create partial payment intentionally;
- log structured error;
- buyer gets retry message.

## 51.2 Midtrans create failed

- payment remains not created/failed;
- release reserved stock safely;
- buyer gets:
  `Pembayaran belum dapat dibuat. Silakan coba lagi.`

## 51.3 Midtrans status timeout

- do not assume paid;
- keep pending/manual review;
- retry via secondary path.

## 51.4 Telegram send failed

- mark fulfillment FAILED;
- do not revert payment;
- do not return SOLD stock to inventory;
- allow retry.

## 51.5 Import failed partially

Prefer validation before write.

For confirmed import, use multi-location update where possible.

Return clear totals:

```text
requested
imported
duplicate
invalid
failed
```

---

# 52. Security Requirements

## 52.1 Secrets

Secrets only in Vercel Environment Variables.

## 52.2 Admin authorization

Every admin mutation re-checks server-side admin identity.

## 52.3 CSRF

Admin mutation endpoints using cookie auth harus memiliki CSRF mitigation.

Minimum acceptable:

- SameSite cookie;
- Origin/Referer validation;
- POST-only mutation;
- optional CSRF token.

## 52.4 XSS

Inventory payload can contain arbitrary user-controlled text.

When rendering:

- escape by default;
- never use unsafe HTML;
- no `dangerouslySetInnerHTML` for stock payload.

## 52.5 CSV injection

If later exporting CSV, escape values beginning with spreadsheet formula characters.

## 52.6 Webhook authenticity

Verify Telegram secret.

Verify Midtrans authenticity/signature and authoritative status.

## 52.7 Replay/idempotency

Repeated webhook/callback must be safe.

## 52.8 Least data

Store only data needed for fulfillment/audit.

---

# 53. Data Retention

MVP suggested:

- orders: retained;
- payment metadata: retained;
- audit log: retained;
- SOLD inventory payload: retained only as necessary for support;
- webhook raw body: do not retain unless required;
- logs: no sensitive payload.

Future owner can add configurable retention policy.

---

# 54. Testing Strategy

## 54.1 Unit tests

Test:

- price validation;
- status normalization;
- state transition guards;
- stock normalization;
- hash duplicate detection;
- inventory status transitions;
- fulfillment idempotency;
- webhook signature helper;
- amount comparison.

## 54.2 Firebase emulator tests

Recommended Firebase Emulator Suite for:

- RTDB operations;
- transaction concurrency;
- auth-related logic where practical.

## 54.3 Inventory concurrency test

Required test:

```text
one AVAILABLE stock
20 parallel reservation attempts
```

Expected:

```text
exactly 1 committed reservation
19 failures/no-stock
```

## 54.4 Payment duplicate test

Send same valid payment event multiple times.

Expected:

```text
order paid once
stock sold once
Telegram fulfillment logical send once
```

Mock Telegram API.

## 54.5 Fulfillment concurrent test

Call:

```text
fulfillOrder(orderId)
```

simultaneously multiple times.

Expected:

```text
one process owns PROCESSING
one SENT
no duplicate delivery
```

## 54.6 Admin auth tests

- unauthenticated denied;
- authenticated non-admin denied;
- inactive admin denied;
- owner allowed.

## 54.7 Import tests

- blank line;
- duplicate same batch;
- duplicate existing inventory;
- CRLF;
- UTF-8;
- invalid CSV header;
- large but permitted batch.

## 54.8 Sandbox E2E

Test minimum:

1. buyer opens catalog;
2. selects product;
3. stock reserved;
4. QRIS created in Midtrans Sandbox;
5. simulated payment success;
6. webhook received;
7. provider status verified;
8. stock becomes SOLD;
9. product delivered;
10. order COMPLETED.

Also:

- expired transaction;
- duplicate webhook;
- wrong amount;
- invalid signature;
- Telegram send fail;
- out of stock.

---

# 55. Performance & Limits

MVP optimization:

- avoid full-root RTDB reads;
- use index nodes;
- paginate inventory;
- paginate orders;
- do not load all SOLD inventory;
- limit import size;
- cache only non-sensitive public-ish server data if needed;
- avoid client realtime listener for entire database.

Initial reasonable page sizes:

```text
Orders: 25-50
Inventory: 25-100
```

Agent may tune.

---

# 56. Observability

Minimum dashboard indicators:

- webhook error count;
- payment pending count;
- fulfillment failed count;
- stale reservation count;
- low stock.

At least structured logs for:

```text
order_created
stock_reserved
payment_created
payment_webhook_received
payment_verified
payment_rejected
stock_sold
fulfillment_started
fulfillment_sent
fulfillment_failed
stock_released
```

---

# 57. Low Stock

Product may have optional:

```text
lowStockThreshold
```

If available count <= threshold:

- show warning on dashboard;
- optional Telegram notification to owner.

Notification must not spam repeatedly.

Use cooldown/dedupe key if implemented.

---

# 58. Health Endpoint

```text
GET /api/health
```

Response does not expose secret.

Example:

```json
{
  "status": "ok",
  "timestamp": "2026-08-17T00:00:00.000Z"
}
```

Optional server-side checks must be lightweight.

---

# 59. Acceptance Criteria MVP

MVP cannot be declared complete unless all are true.

## Telegram

- [ ] `/start` works.
- [ ] Catalog works.
- [ ] Product detail works.
- [ ] Buyer can create order.
- [ ] Buyer can view own orders.
- [ ] Buyer can check status.
- [ ] QRIS is delivered in chat.

## Payment

- [ ] Midtrans Sandbox integration works.
- [ ] Dynamic QRIS created per order.
- [ ] Correct amount used.
- [ ] Valid webhook recognized.
- [ ] Invalid webhook rejected.
- [ ] Provider Get Status verification works.
- [ ] Duplicate webhook is idempotent.
- [ ] Pending does not trigger fulfillment.
- [ ] Settlement/success triggers fulfillment once.
- [ ] Expired payment releases reservation safely.

## Inventory

- [ ] Single stock add works from website.
- [ ] Bulk paste works.
- [ ] TXT upload works.
- [ ] CSV upload works.
- [ ] Preview works.
- [ ] Duplicate detection works.
- [ ] Inventory masking works.
- [ ] Disable AVAILABLE works.
- [ ] SOLD cannot be accidentally reused.
- [ ] Reservation uses Firebase transaction.
- [ ] Concurrent reservation cannot double-sell.

## Fulfillment

- [ ] LICENSE_KEY works.
- [ ] TEXT works.
- [ ] TELEGRAM_FILE works.
- [ ] Telegram failure becomes FAILED.
- [ ] Retry works.
- [ ] Concurrent retry cannot double send logically.
- [ ] Completed order is terminal for normal flow.

## Admin

- [ ] Firebase Auth login works.
- [ ] Session cookie works.
- [ ] Unauthorized admin routes blocked.
- [ ] Product CRUD works.
- [ ] Inventory page works.
- [ ] Orders page works.
- [ ] Order detail works.
- [ ] Payment status check works.
- [ ] Retry fulfillment works.
- [ ] Audit log records critical admin mutations.

## Security

- [ ] Service account not exposed.
- [ ] Database production rules are closed.
- [ ] Telegram webhook secret verified.
- [ ] Midtrans payment verified server-side.
- [ ] Secrets absent from git.
- [ ] Sensitive stock data absent from logs.
- [ ] Admin APIs perform server authorization.
- [ ] CSRF mitigation exists.

## Deployment

- [ ] Vercel production deployment works.
- [ ] Custom domain optional but supported.
- [ ] Telegram production webhook registered.
- [ ] Midtrans production notification URL configured.
- [ ] Firebase production project configured.
- [ ] Production environment variables configured.
- [ ] Sandbox E2E passed before production keys enabled.

---

# 60. Implementation Plan untuk AI Coding Agent

---

## PHASE 0 — Repository Bootstrap

### [AGENT] Tasks

- [ ] Create Next.js App Router TypeScript project.
- [ ] Setup Tailwind.
- [ ] Setup shadcn/ui or equivalent.
- [ ] Setup ESLint.
- [ ] Setup typecheck command.
- [ ] Setup Vitest.
- [ ] Create `docs/PRD.md`.
- [ ] Create `docs/IMPLEMENTATION_STATUS.md`.
- [ ] Create `.env.example`.
- [ ] Create safe `.gitignore`.
- [ ] Add basic `/api/health`.
- [ ] Create base folder architecture.

### Gate 0

Must pass:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

---

## PHASE 1 — Firebase Foundation

### [AGENT] Tasks

- [ ] Add Firebase client SDK.
- [ ] Add Firebase Admin SDK.
- [ ] Implement admin singleton.
- [ ] Implement RTDB helpers.
- [ ] Add closed production RTDB rules file.
- [ ] Implement typed repository/service wrappers.
- [ ] Add Firebase emulator support for tests.
- [ ] Document required env vars.

### Gate 1

- [ ] Server can read/write test node using emulator.
- [ ] Server modules do not enter client bundle.
- [ ] No service account data exposed.
- [ ] Tests pass.

---

## PHASE 2 — Admin Authentication

### [AGENT] Tasks

- [ ] Build `/admin/login`.
- [ ] Firebase email/password login.
- [ ] Exchange ID token for session cookie.
- [ ] Verify cookie server-side.
- [ ] Verify `/admins/{uid}`.
- [ ] Protect admin pages.
- [ ] Implement logout.
- [ ] Add admin auth tests.

### [OWNER] Required before final validation

- [ ] Create owner Firebase Auth account.
- [ ] Add owner UID into `/admins/{uid}`.

### Gate 2

- [ ] Owner can log in.
- [ ] Non-admin cannot access admin.
- [ ] Logout clears session.
- [ ] Cookie secure in production.

---

## PHASE 3 — Products

### [AGENT] Tasks

- [ ] Product schema.
- [ ] Product service.
- [ ] Product admin list.
- [ ] Product create.
- [ ] Product edit.
- [ ] Enable/disable.
- [ ] Price validation.
- [ ] Product type validation.
- [ ] Audit log.

### Gate 3

Admin can fully manage MVP product definitions.

---

## PHASE 4 — Inventory Web Admin

### [AGENT] Tasks

- [ ] Inventory data model.
- [ ] Inventory status index.
- [ ] Stock counters.
- [ ] Single add.
- [ ] Payload hash.
- [ ] Duplicate detection.
- [ ] Bulk paste preview.
- [ ] Bulk paste confirm.
- [ ] `.txt` parser.
- [ ] `.csv` parser.
- [ ] Import history.
- [ ] Inventory list.
- [ ] Pagination.
- [ ] Filter.
- [ ] Payload masking.
- [ ] Reveal endpoint.
- [ ] Disable.
- [ ] Re-enable.
- [ ] Audit log.
- [ ] Concurrency tests.

### Gate 4

- [ ] Admin can insert 1 stock.
- [ ] Admin can paste 100+ stock.
- [ ] Duplicate rejected.
- [ ] Import totals correct.
- [ ] Inventory state indexes consistent.
- [ ] Reserved/Sold protections work.

---

## PHASE 5 — Telegram Foundation

### [AGENT] Tasks

- [ ] Install grammY.
- [ ] Create bot.
- [ ] Implement webhook route.
- [ ] Verify Telegram webhook secret.
- [ ] Implement `/start`.
- [ ] Implement catalog.
- [ ] Product detail.
- [ ] Orders menu placeholder.
- [ ] Help.

### [OWNER]

- [ ] Create BotFather bot.
- [ ] Provide token through env.
- [ ] Configure bot identity.

### Gate 5

Telegram webhook receives real sandbox/dev messages and catalog is usable.

---

## PHASE 6 — Orders & Stock Reservation

### [AGENT] Tasks

- [ ] Order ID generator.
- [ ] Orders model.
- [ ] ordersByUser index.
- [ ] ordersByStatus index.
- [ ] Reservation transaction.
- [ ] Release reservation transaction.
- [ ] Buyer order history.
- [ ] Order state transition guards.
- [ ] Parallel reservation test.

### Gate 6

Test:

```text
1 stock
>=20 concurrent buyers
```

Expected:

```text
1 reservation only
```

---

## PHASE 7 — Midtrans Sandbox QRIS

### [AGENT] Tasks

- [ ] PaymentProvider interface.
- [ ] Midtrans adapter.
- [ ] Sandbox config.
- [ ] Create QRIS payment.
- [ ] Persist payment.
- [ ] QR image delivery.
- [ ] Expiry display.
- [ ] Error/release reservation handling.

### [OWNER]

- [ ] Create Midtrans account.
- [ ] Obtain sandbox keys.

### Gate 7

Buyer can create an order and receive payable Sandbox dynamic QRIS.

---

## PHASE 8 — Payment Webhook & Verification

### [AGENT] Tasks

- [ ] Midtrans webhook route.
- [ ] Payload validation.
- [ ] Signature/authenticity verification.
- [ ] Get Status call.
- [ ] Amount verification.
- [ ] Status normalization.
- [ ] Event idempotency.
- [ ] Order/payment transitions.
- [ ] Expired/cancelled release.
- [ ] Invalid webhook tests.
- [ ] Duplicate webhook tests.

### Gate 8

- [ ] Fake webhook cannot mark paid.
- [ ] Wrong amount cannot fulfill.
- [ ] Duplicate success webhook safe.
- [ ] Valid sandbox success moves order to PAID.

---

## PHASE 9 — Fulfillment

### [AGENT] Tasks

- [ ] Fulfillment record.
- [ ] Atomic PROCESSING claim.
- [ ] LICENSE_KEY delivery.
- [ ] TEXT delivery.
- [ ] TELEGRAM_FILE delivery.
- [ ] mark SENT.
- [ ] mark FAILED.
- [ ] admin retry.
- [ ] buyer status retry.
- [ ] concurrency tests.

### Gate 9

Paid order delivers exactly one logical product and becomes COMPLETED.

---

## PHASE 10 — Admin Orders & Operations

### [AGENT] Tasks

- [ ] Admin orders list.
- [ ] Filters.
- [ ] Order detail.
- [ ] Payment detail.
- [ ] Check provider status button.
- [ ] Retry fulfillment.
- [ ] Dashboard metrics.
- [ ] Low stock indicator.
- [ ] Audit log screen.

### Gate 10

Owner can operate the store without editing Firebase manually.

---

## PHASE 11 — Reconciliation & Hardening

### [AGENT] Tasks

- [ ] `/api/internal/reconcile`.
- [ ] `CRON_SECRET`.
- [ ] stale pending reconciliation.
- [ ] stale reservation reconciliation.
- [ ] paid-without-fulfillment reconciliation.
- [ ] structured logs.
- [ ] CSRF mitigation.
- [ ] rate limiting.
- [ ] error redaction.
- [ ] security review.
- [ ] run full automated tests.

### Gate 11

Recovery paths validated without requiring a persistent worker.

---

## PHASE 12 — Production Deployment

### [AGENT] Tasks

- [ ] Vercel deployment configuration.
- [ ] Environment validation.
- [ ] Production webhook setup instructions.
- [ ] Production Firebase rules verification.
- [ ] Build checks.
- [ ] Smoke-test scripts/checklist.
- [ ] `docs/RUNBOOK.md`.

### [OWNER] Tasks

- [ ] Configure Vercel env.
- [ ] Activate Midtrans production QRIS.
- [ ] Configure Midtrans notification URL.
- [ ] Set Telegram webhook production URL.
- [ ] Verify bank settlement.
- [ ] Complete actual low-value test purchase.

### Gate 12 — GO LIVE

All acceptance criteria complete.

---

# 61. `docs/IMPLEMENTATION_STATUS.md` Template

```md
# Implementation Status

## Current Phase

PHASE X — Name

## Completed

- [x] ...

## In Progress

- [ ] ...

## Blocked / Owner Input Required

- [ ] ...

## Tests Last Run

- lint:
- typecheck:
- unit:
- integration:
- build:

## Last Change Summary

...

## Next Exact Task

...
```

Agent wajib update setelah task penting.

---

# 62. OWNER — Yang Harus Kamu Siapkan Sendiri

Bagian ini **bukan pekerjaan AI coding agent** kecuali owner memberikan akses secara eksplisit.

## 62.1 Telegram

- [ ] Buat bot melalui BotFather.
- [ ] Tentukan nama bot.
- [ ] Tentukan username bot.
- [ ] Simpan bot token.
- [ ] Tentukan username support.
- [ ] Tentukan Telegram ID owner untuk notifikasi opsional.

Do not paste production token ke prompt publik.

## 62.2 Firebase

- [ ] Buat Firebase project.
- [ ] Enable Realtime Database.
- [ ] Pilih region yang sesuai kebutuhan.
- [ ] Enable Firebase Authentication.
- [ ] Enable Email/Password provider.
- [ ] Buat user admin owner.
- [ ] Catat Firebase UID.
- [ ] Tambahkan owner pada `/admins/{uid}`.
- [ ] Buat service account credential/server credential.
- [ ] Simpan credential hanya di Vercel environment variables.
- [ ] Pastikan production rules tidak public.

## 62.3 Midtrans

- [ ] Buat akun merchant Midtrans.
- [ ] Lengkapi data bisnis.
- [ ] Lengkapi proses aktivasi yang diminta Midtrans.
- [ ] Aktifkan QRIS.
- [ ] Siapkan rekening settlement.
- [ ] Ambil Sandbox Server Key.
- [ ] Ambil Sandbox Client Key bila dibutuhkan.
- [ ] Setelah test selesai, ambil Production Server Key.
- [ ] Konfigurasi Payment Notification URL.
- [ ] Lakukan payment real kecil sebelum launch penuh.

## 62.4 Vercel

- [ ] Buat akun/project Vercel.
- [ ] Connect repository GitHub/Git provider.
- [ ] Isi Environment Variables.
- [ ] Tentukan production domain.
- [ ] Jika perlu, beli/siapkan custom domain.
- [ ] Pastikan HTTPS aktif.
- [ ] Evaluasi plan Vercel jika membutuhkan cron lebih sering daripada kemampuan plan saat itu.

## 62.5 Store identity

- [ ] Nama toko.
- [ ] Logo opsional.
- [ ] Deskripsi toko.
- [ ] Telegram support.
- [ ] Jam support.
- [ ] Terms.
- [ ] Refund policy.
- [ ] Privacy policy jika diperlukan.

## 62.6 Produk

Untuk setiap produk:

- [ ] Nama.
- [ ] Deskripsi.
- [ ] Harga.
- [ ] Type.
- [ ] Stock awal.
- [ ] Cara penggunaan.
- [ ] Garansi/kebijakan penggantian jika ada.

## 62.7 Inventory

Owner harus memastikan:

- memiliki hak menjual produk;
- credential/key legal untuk didistribusikan;
- satu baris benar-benar merepresentasikan satu unit;
- data stok tidak mengandung informasi pihak lain yang tidak boleh dibagikan.

---

# 63. Secret yang Tidak Boleh Masuk Git

```text
.env
.env.local
.env.production
service-account*.json
firebase-admin*.json
```

Suggested `.gitignore` minimal:

```gitignore
node_modules/
.next/
.vercel/

.env
.env.*
!.env.example

*.log

service-account*.json
firebase-admin*.json

coverage/
```

---

# 64. `.env.example`

```dotenv
# App
APP_URL=
STORE_NAME=
SESSION_COOKIE_NAME=store_session
CRON_SECRET=

# Firebase Admin
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
FIREBASE_DATABASE_URL=

# Firebase Web
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=

# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=

# QRISGate
QRISGATE_BASE_URL=https://qrisgate.web.id
QRISGATE_API_KEY=
QRISGATE_WEBHOOK_SECRET=
```

`.env.example` tidak boleh berisi secret asli.

---

# 65. Operational Runbook Minimum

## 65.1 User sudah bayar tetapi produk belum terkirim

Admin:

1. cari order;
2. klik `Check Provider Status`;
3. jika provider paid:
   - pastikan order PAID;
   - lihat fulfillment;
4. jika FAILED:
   - klik `Retry Fulfillment`;
5. jika masih gagal:
   - cek Telegram delivery error;
   - lakukan support manual;
   - jangan membuat stok SOLD kembali AVAILABLE.

## 65.2 Stock RESERVED terlalu lama

1. lookup order;
2. lookup payment;
3. verify provider status;
4. release hanya jika payment tidak sukses.

## 65.3 Duplicate delivery report

1. jangan langsung memberi stock baru;
2. cek fulfillment record;
3. cek `telegramMessageId`;
4. cek order;
5. cek audit/payment event.

## 65.4 Telegram bot token bocor

1. rotate token melalui BotFather;
2. update Vercel env;
3. redeploy;
4. set webhook ulang;
5. inspect suspicious usage.

## 65.5 Midtrans Server Key bocor

1. rotate credential dari provider;
2. update Vercel;
3. redeploy;
4. audit payment requests;
5. jangan menaruh key baru dalam chat/code.

## 65.6 Firebase service account bocor

1. revoke/delete exposed key;
2. issue replacement;
3. update Vercel;
4. review database access logs/config;
5. verify security settings.

---

# 66. Definition of Done

Proyek dianggap selesai untuk MVP hanya jika:

1. seluruh Phase 0–12 gate passed;
2. test sandbox E2E berhasil;
3. concurrency inventory test berhasil;
4. duplicate webhook test berhasil;
5. duplicate fulfillment test berhasil;
6. Web Admin inventory bisa dipakai owner;
7. owner tidak perlu membuka Firebase Console untuk operasi harian;
8. production secrets ada di Vercel;
9. no secrets in git history;
10. low-value real production payment sukses;
11. QRIS payment otomatis terdeteksi;
12. digital product terkirim otomatis;
13. audit trail tersedia;
14. recovery paths tersedia.

---

# 67. Future Roadmap — Setelah MVP Stabil

## V2.1

- product category;
- product image;
- search catalog;
- stock threshold notification;
- export order CSV;
- export inventory metadata tanpa raw secret.

## V2.2

- multi-admin role;
- 2FA/stronger admin auth;
- additional payment adapter;
- improved dashboard analytics.

## V2.3

- Cloud Tasks/external durable queue jika volume membutuhkan;
- high-frequency reconciliation;
- webhook dead-letter handling;
- stronger observability.

## V3

Pertimbangkan migrasi data domain tertentu ke PostgreSQL jika:

- query/report kompleks;
- multi-store;
- relational reporting;
- accounting;
- high-volume analytics;
- advanced inventory relations.

Firebase RTDB tidak perlu diganti hanya karena toko mulai berjalan; migrasi harus berdasarkan kebutuhan nyata.

---

# 68. Official Technical References

AI coding agent harus memeriksa dokumentasi resmi terbaru ketika implementasi menyentuh API eksternal.

- Firebase Realtime Database — Saving Data / Transactions  
  https://firebase.google.com/docs/database/admin/save-data

- Firebase Realtime Database — Security Rules  
  https://firebase.google.com/docs/database/security

- Firebase Authentication — Manage Session Cookies  
  https://firebase.google.com/docs/auth/admin/manage-cookies

- Vercel Functions  
  https://vercel.com/docs/functions

- Vercel Cron Jobs  
  https://vercel.com/docs/cron-jobs

- Midtrans QRIS  
  https://docs.midtrans.com/reference/qris

- Midtrans HTTP(S) Notification / Webhooks  
  https://docs.midtrans.com/docs/https-notification-webhooks

- Midtrans Get Transaction Status  
  https://docs.midtrans.com/reference/get-transaction-status

- Telegram Bot API  
  https://core.telegram.org/bots/api

Agent tidak boleh mengandalkan blog pihak ketiga sebagai source of truth untuk payment/security API.

---

# 69. Prompt Bootstrap untuk AI Coding Agent

Gunakan prompt berikut bersama dokumen ini:

```text
You are the implementation agent for this repository.

The authoritative specification is docs/PRD.md.
Read it completely before making changes.

Rules:
1. Read README.md, docs/PRD.md, and docs/IMPLEMENTATION_STATUS.md.
2. Determine the current implementation phase.
3. Work only on the next incomplete task within that phase.
4. Do not skip phase gates.
5. Do not introduce PostgreSQL, Prisma, Fastify, Docker, or Redis unless the PRD is explicitly changed.
6. The final stack is Next.js + TypeScript + Vercel + Firebase Realtime Database + Firebase Auth + Firebase Admin SDK + grammY + Midtrans.
7. Never hardcode or invent real credentials.
8. Use Firebase transactions for inventory reservation and any concurrency-sensitive state claim.
9. Payment success must be verified server-side.
10. All webhook and fulfillment handling must be idempotent.
11. Never expose inventory raw payload, Firebase service credentials, Midtrans Server Key, or Telegram Bot Token to client code.
12. Add/update automated tests for every critical behavior.
13. Run lint, typecheck, tests, and build when appropriate.
14. Update docs/IMPLEMENTATION_STATUS.md after each completed task.
15. If owner input is unavailable, record it under Blocked / Owner Input Required and continue with tasks that can be completed safely.
16. Do not expand scope beyond the MVP.

Before coding, state:
- current phase;
- exact task;
- files expected to change;
- acceptance criteria for the task.

Then implement.
```

---

# 70. Final Owner Launch Checklist

## Accounts

- [ ] Telegram bot ready.
- [ ] Firebase project ready.
- [ ] Firebase Auth owner ready.
- [ ] Midtrans merchant ready.
- [ ] QRIS production activated.
- [ ] Vercel project ready.

## Firebase

- [ ] RTDB production URL configured.
- [ ] Database rules closed.
- [ ] Owner UID exists in admins.
- [ ] Service credential only on server env.

## Product

- [ ] At least one product active.
- [ ] Product price correct.
- [ ] Stock inserted through website.
- [ ] Available stock count correct.
- [ ] Fulfillment content checked.

## Payment

- [ ] Sandbox payment success tested.
- [ ] Sandbox expiry tested.
- [ ] Duplicate webhook tested.
- [ ] Invalid webhook tested.
- [ ] Production keys installed.
- [ ] Notification URL installed.
- [ ] Real small-value QRIS test successful.

## Telegram

- [ ] Production webhook installed.
- [ ] Secret token enabled.
- [ ] `/start` works.
- [ ] QR arrives.
- [ ] Product delivery arrives.

## Admin

- [ ] Login works.
- [ ] Product management works.
- [ ] Bulk inventory import works.
- [ ] Orders visible.
- [ ] Retry fulfillment works.
- [ ] Audit log visible.

## Security

- [ ] No production secret in git.
- [ ] No inventory payload in logs.
- [ ] Unauthorized admin access denied.
- [ ] Public RTDB access denied.

## Launch

- [ ] Run full test suite.
- [ ] Run production build.
- [ ] Complete real end-to-end purchase.
- [ ] Confirm money appears in Midtrans transaction.
- [ ] Confirm correct stock becomes SOLD.
- [ ] Confirm buyer receives correct product.
- [ ] Confirm order becomes COMPLETED.

---

# 71. Final Architecture Decision Record

The following decisions are **final for this MVP** unless owner explicitly changes the PRD:

```text
Web Framework       = Next.js App Router
Language            = TypeScript
Hosting             = Vercel
Database            = Firebase Realtime Database
Authentication      = Firebase Authentication
Server DB Access    = Firebase Admin SDK
Admin Interface     = Website
Inventory Input     = Website
Telegram Framework  = grammY
Telegram Mode       = Webhook
Payment             = Midtrans Core API
Payment Method      = Dynamic QRIS
Payment Detection   = Provider Webhook + Server Verification
Inventory Locking   = Firebase RTDB Transaction
Fulfillment         = Automatic Telegram Delivery
Queue               = No permanent worker required for MVP
Deployment Model    = Serverless
Currency            = IDR
Timezone            = Asia/Jakarta
```

Do **not** silently substitute:

```text
PostgreSQL
Firestore
Supabase
Prisma
Fastify
Express standalone server
static QRIS
manual payment detection
screenshot detection
```

unless the owner explicitly approves a new architecture revision.

---

**END OF PRD**
