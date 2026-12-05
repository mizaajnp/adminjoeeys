"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

const FAQS = [
  { q: "Gimana cara belanja di j0eeys?", a: "Buka bot Telegram @j0eeys_bot, ketik /start, lalu pilih menu Katalog Produk. Pilih produk yang kamu mau dan klik Beli Sekarang. Bot akan mengirimkan QRIS untuk pembayaranmu." },
  { q: "Bisa bayar pakai apa aja?", a: "Kamu bisa menggunakan mobile banking atau e-wallet yang mendukung QRIS, seperti BCA mobile, Livin’ by Mandiri, BRImo, GoPay, OVO, DANA, dan ShopeePay. Cukup scan QRIS yang dikirim bot dan selesaikan pembayaran." },
  { q: "Kapan produknya dikirim?", a: "Produk dikirim otomatis ke chat Telegram setelah pembayaran terverifikasi. Detail akun, lisensi, atau file bisa langsung kamu temukan di percakapan dengan bot." },
  { q: "Kalau ada kendala, harus hubungi siapa?", a: "Buka menu Bantuan & Support di bot Telegram untuk menghubungi layanan bantuan. Sertakan detail pesanan dan kendala yang kamu alami agar lebih mudah dibantu. Ketentuan garansi mengikuti produk yang kamu beli." },
  { q: "Bisa belanja tengah malam juga?", a: "Bisa! Bot melayani pembelian otomatis selama 24 jam, setiap hari. Kamu dapat memilih produk, membayar, dan menerima pesanan tanpa menunggu konfirmasi admin." },
];

export default function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  return (
    <div className="faq-list">
      {FAQS.map((faq, index) => {
        const isOpen = openIndex === index;
        return <div key={faq.q} className={`faq-item ${isOpen ? "faq-open" : ""}`}><h3><button id={`faq-question-${index}`} type="button" onClick={() => setOpenIndex(isOpen ? null : index)} aria-expanded={isOpen} aria-controls={`faq-answer-${index}`}><span>{faq.q}</span><Plus size={18} className={isOpen ? "faq-plus is-open" : "faq-plus"} aria-hidden="true" /></button></h3><div id={`faq-answer-${index}`} role="region" aria-labelledby={`faq-question-${index}`} hidden={!isOpen} className="faq-answer">{faq.a}</div></div>;
      })}
    </div>
  );
}
