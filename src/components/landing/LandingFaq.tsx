"use client";

import { useState } from "react";

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: "Bagaimana cara melakukan pembelian di bot?",
    a: "Sangat mudah! Buka bot Telegram @j0eeys_bot, ketik /start, pilih menu 'Katalog Produk', pilih produk yang diinginkan, lalu klik 'Beli Sekarang'. Anda akan langsung menerima gambar QRIS untuk dibayar.",
  },
  {
    q: "Aplikasi apa saja yang bisa digunakan untuk bayar QRIS?",
    a: "Semua aplikasi perbankan (BCA, Mandiri Livin, BRImo, BNI, CIMB, Jago, SeaBank, dll) dan seluruh E-Wallet resmi (GoPay, OVO, DANA, ShopeePay, LinkAja, AstraPay) yang mendukung scan QRIS Bank Indonesia.",
  },
  {
    q: "Berapa lama produk akan dikirim setelah pembayaran?",
    a: "Pengiriman berlangsung 100% otomatis dalam waktu 1 hingga 5 detik setelah pembayaran Anda terverifikasi oleh sistem gateway perbankan.",
  },
  {
    q: "Bagaimana jika ada kendala pada akun / produk yang dibeli?",
    a: "Toko kami menyediakan garansi penggantian jika ada kendala pada akun yang diterima. Anda bisa langsung menghubungi CS kami melalui tombol 'Bantuan & Support' di bot Telegram.",
  },
  {
    q: "Apakah toko ini buka 24 jam non-stop?",
    a: "Ya! Sistem kami berjalan di cloud server 24/7 tanpa henti, sehingga Anda dapat melakukan transaksi kapan saja, baik siang maupun tengah malam.",
  },
];

export default function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3 max-w-3xl mx-auto">
      {FAQS.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={idx}
            className="rounded-xl bg-[#121215] border border-[#27272a] overflow-hidden transition-all duration-200"
          >
            <button
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 hover:bg-[#18181b]/50 transition"
            >
              <span className="font-semibold text-sm sm:text-base text-zinc-100">
                {faq.q}
              </span>
              <span
                className={`w-6 h-6 rounded-full bg-[#1e1e24] flex items-center justify-center text-xs text-zinc-400 shrink-0 transition-transform duration-200 ${
                  isOpen ? "rotate-180 text-white bg-zinc-700" : ""
                }`}
              >
                ▼
              </span>
            </button>
            {isOpen && (
              <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-0 text-xs sm:text-sm text-zinc-400 leading-relaxed border-t border-[#222226] mt-2">
                {faq.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
