import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock3,
  CreditCard,
  Headphones,
  PackageCheck,
  QrCode,
  Send,
  ShieldCheck,
  ShoppingBag,
  Terminal,
} from "lucide-react";
import { getData } from "@/lib/firebase/rtdb";
import { isCanvaInviteProduct } from "@/lib/store/canvaInvite";
import type { Product, ProductStats } from "@/types/database";
import LandingFaq from "@/components/landing/LandingFaq";
import LandingHeader from "@/components/landing/LandingHeader";
import ProductCatalog from "@/components/landing/ProductCatalog";

export const dynamic = "force-dynamic";

const botUsername = "j0eeys_bot";
const telegramBotUrl = `https://t.me/${botUsername}`;

const benefits = [
  {
    icon: PackageCheck,
    title: "Pengiriman Otomatis",
    text: "Detail akun atau lisensi langsung tampil di halaman order web maupun dikirim ke chat Telegram segera setelah pembayaran terverifikasi.",
  },
  {
    icon: CreditCard,
    title: "Pembayaran QRIS Universal",
    text: "Mendukung scan QRIS dari seluruh mobile banking dan e-wallet di Indonesia dengan nominal terverifikasi otomatis.",
  },
  {
    icon: Clock3,
    title: "Operasional 24/7 Nonstop",
    text: "Proses pemesanan, reservasi stok, hingga pengiriman berjalan penuh setiap hari tanpa perlu menunggu admin.",
  },
  {
    icon: Headphones,
    title: "Dukungan & Tracking Jelas",
    text: "Pantau status transaksi real-time di halaman order web atau hubungi layanan bantuan melalui bot Telegram.",
  },
];

export default async function HomePage() {
  const storeName = process.env.STORE_NAME || "j0eeys";
  const [rawProducts, rawStats] = await Promise.all([
    getData<Record<string, Product>>("products"),
    getData<Record<string, ProductStats>>("productStats"),
  ]);
  const products = Object.values(rawProducts || {}).filter((p) => p.active);
  const stats = rawStats || {};

  const catalogProducts = products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: p.price,
    type: p.type,
    availableStock: stats[p.id]?.available || 0,
    requiresEmail: isCanvaInviteProduct(p),
  }));

  const totalAvailableUnits = products.reduce((sum, p) => {
    if (p.type !== "LICENSE_KEY" || isCanvaInviteProduct(p)) return sum;
    return sum + (stats[p.id]?.available || 0);
  }, 0);

  return (
    <div className="storefront min-h-screen bg-[#f4f7fb] text-[#0f172a] selection:bg-[#bfdbfe] selection:text-[#0f172a]">
      <a href="#main-content" className="skip-link">
        Lewati ke konten
      </a>

      <LandingHeader storeName={storeName} telegramBotUrl={telegramBotUrl} />

      <main id="main-content">
        {/* Hero Section */}
        <section className="hero-backdrop">
          <div className="brand-container hero-section" aria-labelledby="hero-title">
            <div className="hero-copy">
              <div className="eyebrow">
                <Terminal size={13} aria-hidden="true" />
                <span>SYSTEM // {storeName.toUpperCase()} DIGITAL STORE</span>
              </div>
              <h1 id="hero-title">
                Produk Digital Terverifikasi.{" "}
                <span className="blue-accent">Instan di Web &amp; Telegram.</span>
              </h1>
              <p className="hero-description">
                Platform pemesanan akun, lisensi, dan produk digital otomatis. Order langsung dari
                browser tanpa login atau lewat bot Telegram, bayar QRIS dengan nominal tepat, dan
                terima pesanan dalam hitungan detik.
              </p>

              <div className="hero-actions">
                <a href="#katalog" className="brand-button">
                  <ShoppingBag size={15} aria-hidden="true" />
                  Beli Langsung di Web
                  <ArrowDown size={15} aria-hidden="true" />
                </a>
                <a
                  href={telegramBotUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="secondary-button"
                >
                  <Send size={15} aria-hidden="true" />
                  Buka @{botUsername}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </div>

              <div className="hero-assurances">
                <div>
                  <Check size={14} aria-hidden="true" />
                  <span>24/7 Otomatis</span>
                </div>
                <div>
                  <Check size={14} aria-hidden="true" />
                  <span>QRIS Semua Bank</span>
                </div>
                <div>
                  <Check size={14} aria-hidden="true" />
                  <span>Support Tersedia</span>
                </div>
              </div>
            </div>

            <div className="hero-telemetry">
              <div className="telemetry-panel">
                <div className="telemetry-header">
                  <span>LIVE STORE STATUS</span>
                  <span className="telemetry-online">
                    <span className="telemetry-dot" aria-hidden="true" />
                    ONLINE
                  </span>
                </div>

                <div className="telemetry-grid">
                  <div className="telemetry-cell">
                    <span className="telemetry-label">PRODUK AKTIF</span>
                    <strong className="telemetry-value">{products.length}</strong>
                    <span className="telemetry-sub">Tersedia di katalog</span>
                  </div>
                  <div className="telemetry-cell">
                    <span className="telemetry-label">STOK SIAP KIRIM</span>
                    <strong className="telemetry-value">{totalAvailableUnits}</strong>
                    <span className="telemetry-sub">Unit akun / lisensi</span>
                  </div>
                  <div className="telemetry-cell">
                    <span className="telemetry-label">METODE BAYAR</span>
                    <strong className="telemetry-value telemetry-code">QRIS</strong>
                    <span className="telemetry-sub">Verifikasi otomatis</span>
                  </div>
                  <div className="telemetry-cell">
                    <span className="telemetry-label">BOT RESMI</span>
                    <strong className="telemetry-value telemetry-code">@{botUsername}</strong>
                    <span className="telemetry-sub">Telegram Auto-Store</span>
                  </div>
                </div>

                <div className="telemetry-pipeline">
                  <span>01 PILIH</span>
                  <ArrowRight size={13} aria-hidden="true" />
                  <span>02 SCAN QRIS</span>
                  <ArrowRight size={13} aria-hidden="true" />
                  <span>03 KIRIM OTOMATIS</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Service Strip */}
        <div className="service-strip">
          <div className="brand-container service-strip-inner">
            <div className="service-strip-cell">
              <Clock3 size={16} aria-hidden="true" />
              <span>Otomatis 24/7</span>
            </div>
            <div className="service-strip-cell">
              <QrCode size={16} aria-hidden="true" />
              <span>Verifikasi QRIS</span>
            </div>
            <div className="service-strip-cell">
              <PackageCheck size={16} aria-hidden="true" />
              <span>Pengiriman Instan</span>
            </div>
            <div className="service-strip-cell">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Transaksi Aman</span>
            </div>
          </div>
        </div>

        {/* Katalog Produk */}
        <section
          id="katalog"
          className="brand-container catalog-section section-space"
          aria-labelledby="catalog-title"
        >
          <div className="section-header">
            <div>
              <div className="eyebrow">
                <ShoppingBag size={13} aria-hidden="true" />
                <span>01 // KATALOG PRODUK</span>
              </div>
              <h2 id="catalog-title">Daftar Produk Tersedia</h2>
              <p>
                Klik <strong>Beli Sekarang</strong> untuk memesan langsung di web via QRIS, atau
                gunakan bot Telegram resmi.
              </p>
            </div>
            <span className="catalog-count">
              <span className="status-dot" aria-hidden="true" />
              {products.length} PRODUK AKTIF
            </span>
          </div>

          <ProductCatalog
            products={catalogProducts}
            telegramBotUrl={telegramBotUrl}
            botUsername={botUsername}
          />

          <p className="catalog-footnote">
            <Send size={13} aria-hidden="true" />
            <span>
              Checkout tersedia langsung di web atau melalui{" "}
              <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">
                @{botUsername}
              </a>
              .
            </span>
          </p>
        </section>

        {/* Alur Pemesanan */}
        <section id="cara-kerja" className="how-section section-space" aria-labelledby="how-title">
          <div className="brand-container">
            <div className="section-header centered">
              <div>
                <div className="eyebrow">02 // ALUR PEMESANAN</div>
                <h2 id="how-title">Tiga Langkah Transaksi Otomatis</h2>
                <p>Proses terstruktur dari pemilihan katalog hingga produk diterima tanpa antre.</p>
              </div>
            </div>

            <div className="steps-grid">
              <div className="step-card">
                <div className="step-top">
                  <span className="step-number">01</span>
                  <ShoppingBag size={20} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3>Pilih Produk di Web atau Bot</h3>
                <p>
                  Klik <strong>Beli Sekarang</strong> langsung di katalog web, atau buka{" "}
                  <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">
                    @{botUsername}
                  </a>{" "}
                  dan tentukan jumlah unit.
                </p>
                <span className="step-caption">
                  Tanpa perlu buat akun <ArrowRight size={13} aria-hidden="true" />
                </span>
              </div>

              <div className="step-card">
                <div className="step-top">
                  <span className="step-number">02</span>
                  <QrCode size={20} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3>Scan &amp; Bayar QRIS</h3>
                <p>
                  Sistem menerbitkan kode QRIS unik. Scan dan bayar sesuai nominal tepat termasuk
                  kode unik melalui bank atau e-wallet Anda.
                </p>
                <span className="step-caption">
                  Konfirmasi otomatis real-time <ArrowRight size={13} aria-hidden="true" />
                </span>
              </div>

              <div className="step-card">
                <div className="step-top">
                  <span className="step-number">03</span>
                  <PackageCheck size={20} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3>Terima Produk Instan</h3>
                <p>
                  Segera setelah mutasi terverifikasi, detail akun atau lisensi langsung muncul di
                  halaman order web (atau chat Telegram Anda).
                </p>
                <span className="step-caption">
                  Siap disalin &amp; diunduh instan <ShieldCheck size={13} aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Keunggulan Layanan */}
        <section
          id="keunggulan"
          className="brand-container section-space"
          aria-labelledby="benefits-title"
        >
          <div className="section-header">
            <div>
              <div className="eyebrow">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>03 // STANDAR LAYANAN</span>
              </div>
              <h2 id="benefits-title">Keunggulan Sistem Terintegrasi</h2>
            </div>
            <p className="section-intro">
              Dirancang untuk kecepatan eksekusi, akurasi stok, dan kenyamanan transaksi digital.
            </p>
          </div>

          <div className="benefits-grid">
            {benefits.map(({ icon: Icon, title, text }) => (
              <div className="benefit" key={title}>
                <span className="benefit-icon">
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="brand-container faq-section section-space"
          aria-labelledby="faq-title"
        >
          <div className="faq-intro">
            <div className="eyebrow">04 // PERTANYAAN UMUM</div>
            <h2 id="faq-title">Informasi &amp; Panduan Singkat</h2>
            <p>
              Ringkasan hal penting mengenai pembayaran QRIS, pengiriman otomatis, dan dukungan
              pelanggan.
            </p>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
            >
              Buka Bantuan Bot <ArrowUpRight size={15} />
            </a>
          </div>
          <LandingFaq />
        </section>

        {/* Final CTA */}
        <section className="brand-container final-cta-wrap">
          <div className="final-cta">
            <div className="final-cta-content">
              <div className="eyebrow eyebrow-light">SIAP BERTRANSAKSI 24/7</div>
              <h2>Mulai Pemesanan Otomatis Sekarang.</h2>
              <p>
                Akses katalog lengkap, cek ketersediaan stok real-time, dan selesaikan pembayaran
                QRIS langsung dari Telegram Anda.
              </p>
            </div>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cta-button-primary"
            >
              <Send size={15} aria-hidden="true" />
              Buka @{botUsername}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>

      <footer className="brand-footer">
        <div className="brand-container">
          <div className="footer-main">
            <div>
              <Link href="/" aria-label={`${storeName} — beranda`} className="footer-brand">
                <Image
                  src="/brand/logo-horizontal.webp"
                  alt={storeName}
                  width={1400}
                  height={528}
                  sizes="180px"
                  className="footer-logo"
                />
              </Link>
              <p>
                Layanan produk digital otomatis 24 jam.
                <br />
                Pembayaran QRIS terverifikasi dan pengiriman instan.
              </p>
            </div>

            <div className="footer-links">
              <a href="#katalog">Katalog</a>
              <a href="#cara-kerja">Alur Order</a>
              <a href="#keunggulan">Keunggulan</a>
              <a href="#faq">FAQ</a>
              <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">
                Telegram <ArrowUpRight size={13} />
              </a>
            </div>

            <div className="footer-signoff">
              <ShieldCheck size={18} />
              <span>
                Sistem Terverifikasi.
                <br />
                <strong>Langsung via Telegram.</strong>
              </span>
            </div>
          </div>

          <div className="footer-bottom">
            <span>
              © {new Date().getFullYear()} {storeName}. All rights reserved.
            </span>
            <Link href="/admin/login">
              Admin Portal <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
