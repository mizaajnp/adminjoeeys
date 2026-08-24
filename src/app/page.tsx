import Link from "next/link";
import { getData } from "@/lib/firebase/rtdb";
import type { Product, ProductStats } from "@/types/database";
import LandingFaq from "@/components/landing/LandingFaq";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const storeName = process.env.STORE_NAME || "j0eeys";
  const botUsername = "j0eeys_bot";
  const telegramBotUrl = `https://t.me/${botUsername}`;

  // Fetch live products and stock stats
  const rawProducts = (await getData<Record<string, Product>>("products")) || {};
  const rawStats = (await getData<Record<string, ProductStats>>("productStats")) || {};

  const products = Object.values(rawProducts).filter((p) => p.active);

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] selection:bg-white selection:text-zinc-950 font-sans">
      {/* Background Ambient Glows */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-blue-600/10 rounded-full blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[450px] h-[450px] bg-purple-600/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-20 -left-40 w-[450px] h-[450px] bg-emerald-600/10 rounded-full blur-[140px]" />
      </div>

      {/* 1. NAVBAR */}
      <header className="sticky top-0 z-50 bg-[#09090b]/80 backdrop-blur-md border-b border-[#222226]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-zinc-950 font-bold text-sm shadow-sm">
              ⚡
            </div>
            <div className="font-bold text-base tracking-tight text-zinc-100">
              {storeName}
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
            <a href="#katalog" className="hover:text-white transition">
              Katalog Produk
            </a>
            <a href="#cara-kerja" className="hover:text-white transition">
              Cara Order
            </a>
            <a href="#keunggulan" className="hover:text-white transition">
              Keunggulan
            </a>
            <a href="#faq" className="hover:text-white transition">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/admin/login"
              className="text-xs font-medium text-zinc-400 hover:text-zinc-200 px-3 py-1.5 transition hidden sm:inline-block"
            >
              Admin Panel
            </Link>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition shadow-sm active:scale-95 flex items-center gap-1.5"
            >
              <span>🤖</span>
              <span>Buka Bot Telegram</span>
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10 space-y-24 sm:space-y-32 pb-24">
        {/* 2. HERO SECTION */}
        <section className="pt-16 sm:pt-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center space-y-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#18181b] border border-[#27272a] text-xs font-medium text-zinc-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Sistem Otomatis 24 Jam • Pembayaran QRIS Instan</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-zinc-100 leading-[1.15] max-w-4xl mx-auto">
            Beli Akun, Lisensi &amp; Produk Digital Otomatis via{" "}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
              Telegram
            </span>
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Tanpa perlu menunggu konfirmasi admin. Pilih produk favorit Anda, scan kode QRIS menggunakan mobile banking atau e-wallet apa saja, dan pesanan Anda langsung terkirim otomatis detik itu juga.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-bold text-sm transition shadow-lg shadow-white/10 active:scale-95 flex items-center justify-center gap-2"
            >
              <span>🚀</span>
              <span>Beli Sekarang di @{botUsername}</span>
            </a>
            <a
              href="#katalog"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#18181b] hover:bg-zinc-800 text-zinc-200 font-semibold text-sm border border-[#27272a] transition flex items-center justify-center gap-2"
            >
              <span>🛍</span>
              <span>Lihat Katalog Produk</span>
            </a>
          </div>

          {/* Social Proof / Key Highlights */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-8 border-t border-[#222226] max-w-4xl mx-auto text-left">
            <div className="p-3.5 rounded-xl bg-[#121215]/60 border border-[#222226]">
              <div className="text-xs text-zinc-500 font-medium">Kecepatan Kirim</div>
              <div className="text-base font-bold text-zinc-200 mt-0.5">⚡ &lt; 5 Detik</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#121215]/60 border border-[#222226]">
              <div className="text-xs text-zinc-500 font-medium">Metode Pembayaran</div>
              <div className="text-base font-bold text-emerald-400 mt-0.5">💳 Semua QRIS</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#121215]/60 border border-[#222226]">
              <div className="text-xs text-zinc-500 font-medium">Jam Operasional</div>
              <div className="text-base font-bold text-blue-400 mt-0.5">🤖 24 Jam Non-Stop</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#121215]/60 border border-[#222226]">
              <div className="text-xs text-zinc-500 font-medium">Kualitas Akun</div>
              <div className="text-base font-bold text-purple-400 mt-0.5">🛡️ Bergaransi</div>
            </div>
          </div>
        </section>

        {/* 3. LIVE PRODUCT SHOWCASE */}
        <section id="katalog" className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
              Katalog Produk Tersedia
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              Daftar produk aktif yang siap dibeli dan dikirim otomatis melalui bot Telegram
            </p>
          </div>

          {products.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-[#121215] border border-[#27272a] space-y-3 max-w-md mx-auto">
              <div className="text-3xl">🛍</div>
              <div className="text-sm font-semibold text-zinc-200">Belum Ada Produk</div>
              <p className="text-xs text-zinc-400">
                Admin sedang memperbarui daftar stok produk. Silakan cek kembali beberapa saat lagi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((prod) => {
                const stock = rawStats[prod.id]?.available || 0;
                let stockBadge = (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                    Unlimited
                  </span>
                );

                if (prod.type === "LICENSE_KEY") {
                  if (stock > 5) {
                    stockBadge = (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        Stok Tersedia ({stock})
                      </span>
                    );
                  } else if (stock > 0) {
                    stockBadge = (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        Stok Terbatas ({stock})
                      </span>
                    );
                  } else {
                    stockBadge = (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        Stok Habis
                      </span>
                    );
                  }
                }

                return (
                  <div
                    key={prod.id}
                    className="p-6 rounded-2xl bg-[#121215] border border-[#27272a] hover:border-zinc-700 transition-all duration-200 flex flex-col justify-between space-y-6 shadow-sm group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#1a1a1e] text-zinc-400 border border-[#2e2e33]">
                          {prod.type}
                        </span>
                        {stockBadge}
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-zinc-100 group-hover:text-white transition">
                          {prod.name}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {prod.description || "Produk digital berkualitas dengan pengiriman otomatis instan."}
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#222226] flex items-center justify-between gap-4">
                      <div>
                        <div className="text-[10px] text-zinc-500 font-medium">Harga</div>
                        <div className="text-lg font-extrabold text-zinc-100">
                          Rp{prod.price.toLocaleString("id-ID")}
                        </div>
                      </div>

                      <a
                        href={telegramBotUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-bold text-xs transition shadow-sm active:scale-95 flex items-center gap-1.5"
                      >
                        <span>Beli di Bot</span>
                        <span>&rarr;</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. HOW IT WORKS (3 Simple Steps) */}
        <section id="cara-kerja" className="px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
              Cara Order Sangat Mudah
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              Hanya 3 langkah sederhana untuk mendapatkan produk digital dalam hitungan detik
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-[#121215] border border-[#27272a] space-y-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold text-sm">
                01
              </div>
              <h3 className="text-base font-bold text-zinc-100">
                Pilih Produk di Telegram
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Buka bot <span className="text-zinc-200 font-mono">@{botUsername}</span>, ketik <span className="text-zinc-200 font-mono">/start</span>, lalu pilih produk yang Anda butuhkan di menu Katalog.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#121215] border border-[#27272a] space-y-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center font-bold text-sm">
                02
              </div>
              <h3 className="text-base font-bold text-zinc-100">
                Scan &amp; Bayar via QRIS
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Bot akan mengirimkan gambar QRIS unik. Scan menggunakan aplikasi m-Banking (BCA, Mandiri, BRI) atau E-Wallet (GoPay, OVO, Dana).
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#121215] border border-[#27272a] space-y-4">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center justify-center font-bold text-sm">
                03
              </div>
              <h3 className="text-base font-bold text-zinc-100">
                Produk Terkirim Instan
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Begitu pembayaran terverifikasi, detail akun / lisensi / file langsung dikirim otomatis ke chat Telegram Anda saat itu juga.
              </p>
            </div>
          </div>
        </section>

        {/* 5. KEUNGGULAN TOKO */}
        <section id="keunggulan" className="px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
              Mengapa Berbelanja di {storeName}?
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              Keamanan, kecepatan, dan kenyamanan bertransaksi adalah prioritas utama kami
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] space-y-2">
              <div className="text-2xl">⚡</div>
              <div className="font-bold text-sm text-zinc-100">Auto-Delivery Instan</div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Pengiriman otomatis berbasis cloud server tanpa ketergantungan admin manual.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] space-y-2">
              <div className="text-2xl">💳</div>
              <div className="font-bold text-sm text-zinc-100">QRIS Dinamis Resmi</div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Nominal pas tanpa kode unik membingungkan, terverifikasi otomatis oleh gateway bank.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] space-y-2">
              <div className="text-2xl">🔒</div>
              <div className="font-bold text-sm text-zinc-100">Anti-Duplikasi Stok</div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Setiap akun dilindungi hash enkripsi SHA-256 dan hanya diberikan ke 1 pembeli.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] space-y-2">
              <div className="text-2xl">🛡️</div>
              <div className="font-bold text-sm text-zinc-100">Garansi &amp; Support</div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Layanan bantuan siap membantu jika Anda mengalami kendala pada produk yang dibeli.
              </p>
            </div>
          </div>
        </section>

        {/* 6. FAQ SECTION */}
        <section id="faq" className="px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
              Jawaban lengkap seputar alur transaksi, pembayaran, dan garansi
            </p>
          </div>

          <LandingFaq />
        </section>

        {/* 7. BOTTOM CTA BANNER */}
        <section className="px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
          <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-b from-[#18181b] to-[#121215] border border-[#27272a] text-center space-y-6 shadow-2xl relative overflow-hidden">
            <div className="absolute inset-0 bg-blue-500/5 blur-3xl pointer-events-none" />
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white text-zinc-950 font-bold text-2xl shadow-lg">
              ⚡
            </div>
            <div className="space-y-2 max-w-xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 tracking-tight">
                Siap Melakukan Transaksi Pertama?
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Buka bot Telegram sekarang dan nikmati kemudahan pembelian produk digital 24 jam non-stop.
              </p>
            </div>
            <div className="pt-2">
              <a
                href={telegramBotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-bold text-sm transition shadow-xl active:scale-95 inline-flex items-center gap-2"
              >
                <span>🤖</span>
                <span>Buka Bot @{botUsername}</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* 8. FOOTER */}
      <footer className="border-t border-[#222226] bg-[#070709] py-8 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-300">{storeName}</span>
            <span>• AutoStore Digital Telegram Bot</span>
          </div>
          <div className="flex items-center gap-6">
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-white transition"
            >
              Telegram Bot (@{botUsername})
            </a>
            <Link href="/admin/login" className="text-zinc-400 hover:text-white transition">
              Web Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
