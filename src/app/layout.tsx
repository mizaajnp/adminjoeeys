import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AutoStore Admin & Dashboard",
  description: "Telegram AutoStore Management Dashboard & Backend",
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
      <body className="antialiased min-h-screen bg-[#09090b] text-[#f4f4f5]">
        {children}
      </body>
    </html>
  );
}
