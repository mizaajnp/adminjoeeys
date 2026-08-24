# 📋 Checklist Persiapan Owner — Telegram AutoStore Bot

Sebelum proyek dieksekusi dan dijalankan, silakan siapkan poin-poin berikut:

---

## 1. 🤖 Telegram Bot
- [ ] **Buat Bot Baru** via [@BotFather](https://t.me/BotFather) di Telegram.
- [ ] **Catat Bot Token** (contoh format: `123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ`).
- [ ] **Tentukan Username Akun Support** untuk komplain/bantuan pembeli (contoh: `@admin_toko`).
- [ ] **Catat User ID Telegram Anda Sendiri** (bisa dicek lewat bot [@userinfobot](https://t.me/userinfobot)) untuk menerima notifikasi admin.

---

## 2. 🔥 Firebase (Cukup 1 Project)
Buka [Firebase Console](https://console.firebase.google.com/):

- [ ] **Buat 1 Project Firebase Baru** (beri nama bebas).
- [ ] **Aktifkan Realtime Database (RTDB)**:
  - Lokasi/Region: Pilih `asia-southeast1` (Singapura) atau default `us-central1`.
  - Catat **Database URL** (contoh: `https://namaproject-default-rtdb.asia-southeast1.firebasedatabase.app`).
- [ ] **Aktifkan Firebase Authentication**:
  - Buka menu *Authentication* $\rightarrow$ Tab *Sign-in method* $\rightarrow$ Aktifkan **Email/Password**.
  - Buka Tab *Users* $\rightarrow$ Klik **Add User** $\rightarrow$ Buat 1 email & password untuk akun login Admin Anda.
  - Catat **User UID** dari akun admin tersebut.
- [ ] **Unduh Service Account Key (Kredensial Server)**:
  - Buka *Project Settings (ikon gerigi)* $\rightarrow$ Tab *Service accounts* $\rightarrow$ Klik **Generate new private key**.
  - Simpan file JSON tersebut dengan aman.
  - Ambil data: `project_id`, `client_email`, dan `private_key`.
- [ ] **Ambil Web App Config (Kredensial Web Admin)**:
  - Buka *Project Settings* $\rightarrow$ Tab *General* $\rightarrow$ Scroll ke bawah $\rightarrow$ Klik ikon Web (`</>`).
  - Beri nama app, lalu catat: `apiKey`, `authDomain`, `projectId`, dan `databaseURL`.

---

## 3. 💳 Midtrans (Payment Gateway — QRIS Dinamis)
Buka [Midtrans](https://midtrans.com/):

- [ ] **Daftar Akun Merchant Midtrans**.
- [ ] **Ambil Kredensial Sandbox (Untuk Tahap Pengujian/Dev)**:
  - Masuk ke dashboard Sandbox Midtrans $\rightarrow$ Menu *Settings* $\rightarrow$ *Access Keys*.
  - Catat **Sandbox Server Key** (contoh: `SB-Mid-server-xxxx`).
  - Catat **Sandbox Client Key** (contoh: `SB-Mid-client-xxxx`).
- [ ] *(Opsional untuk nanti saat Go-Live Production)*:
  - Lengkapi verifikasi data usaha/KTP untuk mengaktifkan QRIS Production.
  - Ambil **Production Server Key**.

---

## 4. 🌐 Akun Hosting & Git
- [ ] **Akun GitHub**: Untuk menyimpan repository source code bot & web admin.
- [ ] **Akun Vercel**: Untuk menghubungkan repo GitHub dan men-deploy Web Admin + Webhook Telegram secara gratis & serverless.

---

## 5. 📦 Data Toko & Stok Awal
- [ ] **Nama Toko**: Nama toko yang akan tampil di Telegram bot dan Web Admin.
- [ ] **Daftar Produk**:
  - Nama produk (contoh: *Netflix Premium 1 Bulan*).
  - Deskripsi produk.
  - Harga dalam Rupiah (contoh: `35000` tanpa titik/koma).
  - Tipe produk (`LICENSE_KEY` untuk akun/kode unik, `TEXT` untuk panduan teks, atau `TELEGRAM_FILE` untuk dokumen).
- [ ] **File Stok Produk (Akun/Lisensi)**:
  - Siapkan file teks (`.txt` / `.csv`) atau catatan berisi daftar akun dengan format 1 baris = 1 akun/kode (contoh: `email:password` atau `KODE-LISENSI-1234`).

---

## 6. 📝 Rangkuman Pengisian File `.env.local`
Setelah data di atas terkumpul, datanya tinggal dimasukkan ke file `.env.local`:

```dotenv
# --- IDENTITAS APLIKASI ---
APP_URL=http://localhost:3000
STORE_NAME="j0eeys"
SESSION_COOKIE_NAME=store_session
CRON_SECRET=bebas_ketik_string_acak_32_karakter

# --- FIREBASE ADMIN (DARI FILE SERVICE ACCOUNT JSON) ---
var admin = require("firebase-admin");

var serviceAccount = require("path/to/serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://j0eeys-default-rtdb.asia-southeast1.firebasedatabase.app"
});


# --- FIREBASE WEB (DARI MENU PROJECT SETTINGS -> GENERAL -> WEB APP) ---
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDh1Ce2RSPzrp65jRMQuZ-PzvuLFJtt-L0",
  authDomain: "j0eeys.firebaseapp.com",
  databaseURL: "https://j0eeys-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "j0eeys",
  storageBucket: "j0eeys.firebasestorage.app",
  messagingSenderId: "949216814659",
  appId: "1:949216814659:web:71610c3d7cd52cf4ea16f6",
  measurementId: "G-4MWWV97BWC"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

# --- TELEGRAM BOT ---
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET

# --- MIDTRANS PAYMENT ---
MIDTRANS_SERVER_KEY=YOUR_SERVER_KEY
MIDTRANS_CLIENT_KEY=YOUR_CLIENT_KEY
MIDTRANS_IS_PRODUCTION=false
