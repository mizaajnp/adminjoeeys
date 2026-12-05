"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import AdminLogoutButton from "./LogoutButton";

interface AdminMobileNavProps {
  storeName: string;
  adminEmail?: string;
}

const NAV_ITEMS = [
  { label: "Dashboard", href: "/admin" },
  { label: "Produk", href: "/admin/products" },
  { label: "Inventory / Stok", href: "/admin/inventory" },
  { label: "Pesanan", href: "/admin/orders" },
  { label: "Notifikasi / Broadcast", href: "/admin/broadcast" },
  { label: "Audit Logs", href: "/admin/audit-logs" },
];

export default function AdminMobileNav({ storeName, adminEmail }: AdminMobileNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  if (pathname === "/admin/login") return null;

  return (
    <header className="md:hidden border-b border-[#efdde2] bg-white/95 backdrop-blur sticky top-0 z-40 px-4 py-3">
      <div className="flex items-center justify-between">
        <Link href="/admin" className="relative block w-40 h-12" aria-label={`${storeName} — dashboard`}>
          <Image src="/brand/logo-horizontal.webp" alt={storeName} fill sizes="160px" className="object-contain object-left" priority />
        </Link>

        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 rounded-lg text-[#806b76] hover:text-[#392c35] bg-[#fff0f3] border border-[#efdde2]"
          aria-label={isOpen ? "Tutup menu admin" : "Buka menu admin"}
          aria-expanded={isOpen}
          aria-controls="admin-mobile-menu"
        >
          {isOpen ? (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {isOpen && (
        <nav id="admin-mobile-menu" className="mt-3 pt-3 border-t border-[#efdde2] space-y-1" aria-label="Menu admin">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setIsOpen(false)}
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive
                    ? "bg-[#b83d64] text-white font-semibold"
                    : "text-[#806b76] hover:text-[#392c35] hover:bg-[#fff0f3]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="pt-2 mt-2 border-t border-[#efdde2] flex items-center justify-between">
            <span className="text-xs text-[#806b76] truncate max-w-[200px]">
              {adminEmail || "Admin"}
            </span>
            <AdminLogoutButton />
          </div>
        </nav>
      )}
    </header>
  );
}
