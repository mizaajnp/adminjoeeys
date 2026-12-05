import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Check, Clock3, CreditCard,
  Heart, Headphones, KeyRound, PackageCheck, Send, ShieldCheck,
  ShoppingBag, Sparkles, FileDown, MessageSquareText,
} from "lucide-react";
import { getData } from "@/lib/firebase/rtdb";
import type { Product, ProductStats } from "@/types/database";
import LandingFaq from "@/components/landing/LandingFaq";
import LandingHeader from "@/components/landing/LandingHeader";

export const dynamic = "force-dynamic";

const botUsername = "j0eeys_bot";
const telegramBotUrl = `https://t.me/${botUsername}`;
const productTypes = {
  LICENSE_KEY: { label: "Akun & lisensi", icon: KeyRound },
  TEXT: { label: "Produk digital", icon: MessageSquareText },
  TELEGRAM_FILE: { label: "File digital", icon: FileDown },
};
const benefits = [
  { icon: PackageCheck, title: "Langsung ke chat kamu", text: "Detail produk dikirim otomatis setelah pembayaran terverifikasi." },
  { icon: CreditCard, title: "Bayar sesimpel scan", text: "Pakai mobile banking atau e-wallet favoritmu yang mendukung QRIS." },
  { icon: Clock3, title: "Kapan pun kamu mau", text: "Bot siap melayani setiap hari, dari pagi sampai tengah malam." },
  { icon: Headphones, title: "Ada yang bantu", text: "Temukan menu Bantuan & Support di bot saat kamu butuh bantuan." },
];

export default async function HomePage() {
  const storeName = process.env.STORE_NAME || "j0eeys Premiums";
  const [rawProducts, rawStats] = await Promise.all([
    getData<Record<string, Product>>("products"),
    getData<Record<string, ProductStats>>("productStats"),
  ]);
  const products = Object.values(rawProducts || {}).filter((p) => p.active);
  const stats = rawStats || {};

  return (
    <div className="storefront min-h-screen bg-[#fffaf7] text-[#392c35] selection:bg-[#f5c8d4]">
      <a href="#main-content" className="skip-link">Lewati ke konten</a>
      <div className="announcement-bar">
        <Sparkles size={13} aria-hidden="true" />
        <span>A little premium, a lot of happy.</span>
        <span className="announcement-divider" aria-hidden="true">/</span>
        <span className="hidden sm:inline">Your daily digital favorites</span>
        <Heart size={12} aria-hidden="true" />
      </div>
      <LandingHeader storeName={storeName} telegramBotUrl={telegramBotUrl} />

      <main id="main-content">
        <section className="brand-container hero-section" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="eyebrow"><span className="tiny-star">✦</span> WELCOME TO J0EEYS PREMIUMS</div>
            <h1 id="hero-title">Favorit digitalmu,<br />sekarang lebih<br /><span className="serif-accent">premium.</span><Sparkles className="hero-title-sparkle" aria-hidden="true" /></h1>
            <p className="hero-description">Akun, lisensi, dan produk digital untuk nemenin harimu. Pilih favoritmu, bayar pakai QRIS, lalu terima langsung di Telegram. Semudah itu.</p>
            <div className="hero-actions">
              <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer" className="brand-button"><Send size={17} aria-hidden="true" /> Belanja di Telegram <ArrowUpRight size={17} aria-hidden="true" /></a>
              <a href="#katalog" className="text-link">Lihat katalog <ArrowDown size={16} aria-hidden="true" /></a>
            </div>
            <div className="hero-assurances">
              <span><Check size={14} /> Otomatis 24/7</span>
              <span><Check size={14} /> Pembayaran QRIS</span>
              <span><Check size={14} /> Support tersedia</span>
            </div>
          </div>

          <div className="hero-art">
            <div className="hero-art-card">
              <div className="art-card-top"><span>THE PREMIUM LITTLE THINGS</span><Sparkles size={17} aria-hidden="true" /></div>
              <div className="hero-logo-wrap">
                <Image src="/brand/logo-vertical.webp" alt="Logo j0eeys Premiums dengan maskot burung pink" width={900} height={802} priority sizes="(max-width: 767px) 80vw, 440px" className="hero-logo" />
              </div>
              <div className="art-card-bottom"><span>Made for your digital life.</span><Heart size={15} aria-hidden="true" /></div>
            </div>
            <div className="floating-note"><span className="floating-note-icon"><ShoppingBag size={19} aria-hidden="true" /></span><div><strong>Pilih. Bayar. Enjoy!</strong><span>Upgrade kecil, happy setiap hari.</span></div><span className="note-star" aria-hidden="true">✦</span></div>
            <div className="art-side-note" aria-hidden="true">a little joy, just for you ♡</div>
          </div>
        </section>

        <div className="service-strip">
          <div className="brand-container service-strip-inner">
            <span><Sparkles size={17} /> Digital favorites</span><span className="strip-star" aria-hidden="true">✦</span>
            <span><CreditCard size={17} /> Bayar dengan QRIS</span><span className="strip-star" aria-hidden="true">✦</span>
            <span><PackageCheck size={17} /> Dikirim otomatis</span><span className="strip-star" aria-hidden="true">✦</span>
            <span><Heart size={17} /> A little more premium</span>
          </div>
        </div>

        <section id="katalog" className="brand-container catalog-section section-space" aria-labelledby="catalog-title">
          <div className="section-header">
            <div><div className="eyebrow"><ShoppingBag size={14} /> THE GOOD STUFF</div><h2 id="catalog-title">Temukan favorit <span className="serif-accent">barumu.</span></h2><p>Pilihan produk digital, siap menemani aktivitasmu.</p></div>
            <span className="catalog-count"><span className="status-dot" /> {products.length} produk aktif</span>
          </div>

          {products.length === 0 ? (
            <div className="catalog-empty">
              <span className="empty-icon"><ShoppingBag size={29} strokeWidth={1.5} /></span>
              <h3>Favorit baru sedang disiapkan.</h3>
              <p>Kami sedang memperbarui katalog. Mampir lagi nanti atau cek langsung lewat bot Telegram, ya.</p>
              <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer" className="text-link">Cek di Telegram <ArrowUpRight size={16} /></a>
            </div>
          ) : (
            <div className="product-grid">
              {products.map((product, index) => {
                const stock = stats[product.id]?.available || 0;
                const isLimited = product.type === "LICENSE_KEY";
                const soldOut = isLimited && stock === 0;
                const type = productTypes[product.type];
                const ProductIcon = type.icon;
                return (
                  <article key={product.id} className={`product-card product-tone-${index % 3}`}>
                    <div className="product-card-top"><span className="product-icon"><ProductIcon size={24} strokeWidth={1.5} aria-hidden="true" /></span><span className={`stock-badge ${soldOut ? "stock-empty" : isLimited && stock <= 5 ? "stock-low" : "stock-ready"}`}><span />{!isLimited ? "Selalu tersedia" : soldOut ? "Stok habis" : stock <= 5 ? `Tersisa ${stock}` : `Tersedia · ${stock}`}</span></div>
                    <div className="product-info"><span className="product-category">{type.label}</span><h3>{product.name}</h3><p>{product.description || "Produk digital pilihan dengan pengiriman otomatis ke Telegram kamu."}</p></div>
                    <div className="product-card-bottom"><div><span className="price-label">Harga produk</span><strong>Rp{product.price.toLocaleString("id-ID")}</strong></div><a href={telegramBotUrl} target="_blank" rel="noopener noreferrer" className={soldOut ? "product-buy product-check" : "product-buy"} aria-label={`${soldOut ? "Cek stok" : "Beli"} ${product.name} di Telegram`}>{soldOut ? "Cek di bot" : "Beli sekarang"}<ArrowUpRight size={15} /></a></div>
                  </article>
                );
              })}
            </div>
          )}
          <p className="catalog-footnote"><Send size={13} /> Semua pembelian diproses melalui <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">@{botUsername}</a>.</p>
        </section>

        <section id="cara-kerja" className="how-section section-space" aria-labelledby="how-title">
          <div className="brand-container">
            <div className="section-header centered"><div><div className="eyebrow">LESS HASSLE, MORE HAPPY</div><h2 id="how-title">Tiga langkah. <span className="serif-accent">Beres, deh.</span></h2><p>Tanpa chat bolak-balik. Tanpa menunggu konfirmasi admin.</p></div></div>
            <div className="steps-grid">
              <div className="step-card"><div className="step-top"><span className="step-number">01</span><Send size={24} strokeWidth={1.5} aria-hidden="true" /></div><h3>Pilih yang kamu suka</h3><p>Buka <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">@{botUsername}</a>, ketik <code>/start</code>, lalu pilih produk dari menu katalog.</p><span className="step-caption">Your next favorite awaits <ArrowRight size={14} /></span></div>
              <div className="step-card"><div className="step-top"><span className="step-number">02</span><CreditCard size={26} strokeWidth={1.5} aria-hidden="true" /></div><h3>Scan, bayar, selesai</h3><p>Gunakan QRIS dari bot dan bayar dengan mobile banking atau e-wallet pilihanmu.</p><span className="step-caption">Satu scan, semudah itu <ArrowRight size={14} /></span></div>
              <div className="step-card"><div className="step-top"><span className="step-number">03</span><PackageCheck size={26} strokeWidth={1.5} aria-hidden="true" /></div><h3>Enjoy your upgrade!</h3><p>Setelah pembayaran terverifikasi, detail akun, lisensi, atau file masuk otomatis ke chat kamu.</p><span className="step-caption">Sent with a little love <Heart size={14} /></span></div>
            </div>
          </div>
        </section>

        <section id="keunggulan" className="brand-container section-space" aria-labelledby="benefits-title">
          <div className="section-header"><div><div className="eyebrow"><Heart size={14} /> THE J0EEYS WAY</div><h2 id="benefits-title">Belanja nyaman,<br /><span className="serif-accent">happy kemudian.</span></h2></div><p className="section-intro">Hal-hal kecil yang bikin pengalaman belanja digitalmu terasa lebih menyenangkan.</p></div>
          <div className="benefits-grid">{benefits.map(({ icon: Icon, title, text }) => <div className="benefit" key={title}><span className="benefit-icon"><Icon size={22} strokeWidth={1.5} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></div>)}</div>
        </section>

        <section id="faq" className="brand-container faq-section section-space" aria-labelledby="faq-title">
          <div className="faq-intro"><div className="eyebrow">A LITTLE HELP</div><h2 id="faq-title">Masih<br /><span className="serif-accent">penasaran?</span></h2><p>Kami rangkum yang sering ditanyakan. Biar kamu makin yakin sebelum belanja.</p><a href={telegramBotUrl} target="_blank" rel="noopener noreferrer" className="text-link">Tanya lewat bot <ArrowUpRight size={16} /></a></div>
          <LandingFaq />
        </section>

        <section className="brand-container final-cta-wrap">
          <div className="final-cta"><div className="cta-symbol" aria-hidden="true">✦</div><div><div className="eyebrow">A LITTLE UPGRADE STARTS HERE</div><h2>Harimu pantas dapat<br />sentuhan <span className="serif-accent">premium.</span></h2><p>Yuk, temukan produk digital favoritmu di j0eeys.</p><a href={telegramBotUrl} target="_blank" rel="noopener noreferrer" className="brand-button"><Send size={17} /> Buka @{botUsername} <ArrowUpRight size={17} /></a></div><div className="cta-heart" aria-hidden="true"><Heart strokeWidth={0.7} /></div></div>
        </section>
      </main>

      <footer className="brand-footer"><div className="brand-container"><div className="footer-main"><div><Link href="/" aria-label={`${storeName} — beranda`}><Image src="/brand/logo-horizontal.webp" alt={storeName} width={1400} height={528} sizes="180px" className="footer-logo" /></Link><p>A little premium, a lot of happy.<br />Produk digital untuk setiap harimu.</p></div><div className="footer-links"><a href="#katalog">Katalog</a><a href="#cara-kerja">Cara order</a><a href="#faq">FAQ</a><a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">Telegram <ArrowUpRight size={13} /></a></div><div className="footer-signoff"><ShieldCheck size={18} /><span>Belanja mudah.<br /><strong>Langsung di Telegram.</strong></span></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {storeName}. Made with a little love.</span><Link href="/admin/login">Admin <ArrowUpRight size={12} /></Link></div></div></footer>
    </div>
  );
}
