import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "j0eeys Premiums — Favorit Digitalmu, Lebih Premium",
  description: "Temukan akun, lisensi, dan produk digital pilihan di j0eeys Premiums. Belanja lewat Telegram, bayar dengan QRIS, dan terima produk secara otomatis.",
  applicationName: "j0eeys Premiums",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen bg-[#fffaf7] text-[#392c35]">
        {children}
      </body>
    </html>
  );
}
