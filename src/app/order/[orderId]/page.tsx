import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import LandingHeader from "@/components/landing/LandingHeader";
import WebOrderClient from "@/components/store/WebOrderClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function WebOrderPage({
  params,
  searchParams,
}: {
  params: { orderId: string };
  searchParams: { token?: string | string[] };
}) {
  const storeName = process.env.STORE_NAME || "j0eeys";
  const botUsername = process.env.BOT_USERNAME?.trim().replace(/^@/, "") || "j0eeys_bot";
  const telegramBotUrl = `https://t.me/${botUsername}`;
  const initialToken = typeof searchParams.token === "string" ? searchParams.token : "";

  return (
    <div className="storefront min-h-screen bg-[#f4f7fb] text-[#0f172a] selection:bg-[#bfdbfe] selection:text-[#0f172a] flex flex-col">
      <a href="#main-content" className="skip-link">
        Lewati ke konten
      </a>

      <LandingHeader storeName={storeName} telegramBotUrl={telegramBotUrl} />

      <main id="main-content" className="flex-1">
        <WebOrderClient
          orderId={params.orderId}
          initialToken={initialToken}
          telegramBotUrl={telegramBotUrl}
          botUsername={botUsername}
        />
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
                Layanan produk digital otomatis 24 jam via Web &amp; Telegram.
              </p>
            </div>

            <div className="footer-links">
              <Link href="/#katalog">Katalog</Link>
              <Link href="/#cara-kerja">Alur Order</Link>
              <Link href="/#faq">FAQ</Link>
              <a href={telegramBotUrl} target="_blank" rel="noopener noreferrer">
                Telegram <ArrowUpRight size={13} />
              </a>
            </div>

            <div className="footer-signoff">
              <ShieldCheck size={18} />
              <span>
                Transaksi Terenkripsi.
                <br />
                <strong>Verifikasi QRIS Otomatis.</strong>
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
