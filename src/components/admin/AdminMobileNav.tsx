"use client";

import { useState } from "react";
import Link from "next/link";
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
    <header className="md:hidden border-b border-[#222226] bg-[#0d0d10]/90 backdrop-blur sticky top-0 z-40 px-4 py-3">
      <div className="flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-white flex items-center justify-center text-zinc-950 font-bold text-sm">
            ⚡
          </div>
          <span className="font-bold text-sm text-zinc-100">{storeName}</span>
        </Link>

        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 rounded-lg text-zinc-400 hover:text-white bg-[#18181b] border border-zinc-800"
          aria-label="Toggle Menu"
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
        <div className="mt-3 pt-3 border-t border-zinc-800 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="pt-2 mt-2 border-t border-zinc-800 flex items-center justify-between">
            <span className="text-xs text-zinc-400 truncate max-w-[200px]">
              {adminEmail || "Admin"}
            </span>
            <AdminLogoutButton />
          </div>
        </div>
      )}
    </header>
  );
}
