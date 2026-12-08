"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

const FAQS = [
  {
    q: "Bagaimana cara order langsung di web tanpa Telegram?",
    a: "Pilih produk di katalog halaman utama lalu klik Beli Sekarang. Tentukan jumlah unit dan lanjutkan ke pembayaran QRIS. Setelah QRIS dibayar, detail akun atau lisensi langsung tampil otomatis di halaman pesanan Anda dengan tombol Salin & Download .txt.",
  },
  {
    q: "Apakah tetap bisa pesan lewat bot Telegram?",
    a: "Bisa. Anda tetap dapat memesan melalui bot resmi @j0eeys_bot di Telegram kapan saja, terutama untuk produk berbentuk file Telegram atau jika Anda ingin riwayat pesanan tersimpan langsung di chat Telegram.",
  },
  {
    q: "Metode pembayaran apa saja yang didukung?",
    a: "Pembayaran diproses menggunakan QRIS yang kompatibel dengan seluruh aplikasi perbankan dan dompet digital di Indonesia, termasuk BCA mobile, Livin’ by Mandiri, BRImo, BNI Mobile, GoPay, OVO, DANA, dan ShopeePay.",
  },
  {
    q: "Berapa lama waktu pengiriman produk setelah bayar?",
    a: "Sistem bekerja secara otomatis 24/7. Segera setelah pembayaran QRIS terverifikasi sesuai nominal tepat termasuk kode unik, produk langsung dikirim ke layar halaman order web atau ke chat Telegram Anda dalam hitungan detik.",
  },
  {
    q: "Bagaimana jika halaman order web tidak sengaja tertutup setelah bayar?",
    a: "Buka kembali katalog pada browser yang sama untuk melihat daftar 'Pesanan Web Terakhir', atau simpan link halaman order Anda. Jika butuh bantuan, hubungi support via bot @j0eeys_bot dengan menyertakan Order ID.",
  },
];

export default function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  return (
    <div className="faq-list">
      {FAQS.map((faq, index) => {
        const isOpen = openIndex === index;
        return (
          <div key={faq.q} className={`faq-item ${isOpen ? "faq-open" : ""}`}>
            <h3>
              <button
                id={`faq-question-${index}`}
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : index)}
                aria-expanded={isOpen}
                aria-controls={`faq-answer-${index}`}
              >
                <span>{faq.q}</span>
                <Plus
                  size={18}
                  className={isOpen ? "faq-plus is-open" : "faq-plus"}
                  aria-hidden="true"
                />
              </button>
            </h3>
            <div
              id={`faq-answer-${index}`}
              role="region"
              aria-labelledby={`faq-question-${index}`}
              hidden={!isOpen}
              className="faq-answer"
            >
              {faq.a}
            </div>
          </div>
        );
      })}
    </div>
  );
}
