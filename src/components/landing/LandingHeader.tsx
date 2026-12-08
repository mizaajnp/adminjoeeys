"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Menu, X } from "lucide-react";

const links = [
  { href: "/#katalog", label: "Katalog" },
  { href: "/#cara-kerja", label: "Alur Order" },
  { href: "/#keunggulan", label: "Keunggulan" },
  { href: "/#faq", label: "FAQ" },
];

export default function LandingHeader({
  storeName,
  telegramBotUrl,
}: {
  storeName: string;
  telegramBotUrl: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <header className="brand-header">
      <div className="brand-container header-inner">
        <Link
          href="/"
          aria-label={`${storeName} — beranda`}
          className="header-brand"
          onClick={() => setIsOpen(false)}
        >
          <Image
            src="/brand/logo-horizontal.webp"
            alt={storeName}
            width={1400}
            height={528}
            sizes="160px"
            priority
          />
        </Link>

        <nav className="desktop-nav" aria-label="Navigasi utama">
          {links.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <a
            href={telegramBotUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="header-shop"
          >
            Buka Bot Telegram <ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="mobile-menu-button"
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
            aria-label={isOpen ? "Tutup menu" : "Buka menu"}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {isOpen && (
        <nav id="mobile-navigation" className="mobile-navigation" aria-label="Navigasi seluler">
          {links.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setIsOpen(false)}>
              {link.label}
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
