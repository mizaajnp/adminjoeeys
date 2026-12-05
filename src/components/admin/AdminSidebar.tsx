"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import AdminLogoutButton from "./LogoutButton";

interface AdminSidebarProps {
  adminEmail?: string;
  storeName: string;
}

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    label: "Produk",
    href: "/admin/products",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
    ),
  },
  {
    label: "Inventory / Stok",
    href: "/admin/inventory",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
  {
    label: "Pesanan",
    href: "/admin/orders",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
      </svg>
    ),
  },
  {
    label: "Notifikasi / Broadcast",
    href: "/admin/broadcast",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
      </svg>
    ),
  },
  {
    label: "Audit Logs",
    href: "/admin/audit-logs",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
];

export default function AdminSidebar({ adminEmail, storeName }: AdminSidebarProps) {
  const pathname = usePathname();

  // If on login page, don't render sidebar
  if (pathname === "/admin/login") return null;

  return (
    <aside className="w-64 bg-white border-r border-[#efdde2] flex flex-col justify-between shrink-0 h-screen sticky top-0 hidden md:flex">
      <div>
        {/* Brand Header */}
        <div className="px-5 pt-6 pb-5 border-b border-[#efdde2] space-y-4">
          <Link href="/admin" className="relative block h-16 w-full" aria-label={`${storeName} — dashboard`}>
            <Image
              src="/brand/logo-horizontal.webp"
              alt={storeName}
              fill
              sizes="216px"
              className="object-contain object-left"
              priority
            />
          </Link>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#806b76]">Ruang Admin</span>
            <Link href="/" className="text-[11px] font-semibold text-[#b83d64] hover:underline">Lihat toko ↗</Link>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="p-3 space-y-1" aria-label="Menu admin">
          <div className="px-3 py-2 text-[10px] font-semibold tracking-wider text-[#806b76] uppercase">
            Menu Utama
          </div>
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
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? "bg-[#b83d64] text-white shadow-sm"
                    : "text-[#806b76] hover:text-[#392c35] hover:bg-[#fff0f3]"
                }`}
              >
                <span className={isActive ? "text-white" : "text-[#806b76]"}>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Profile & Logout */}
      <div className="p-4 border-t border-[#efdde2] bg-[#fffaf7]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-[#fff0f3] border border-[#efdde2] flex items-center justify-center text-xs font-bold text-[#66515e]">
              {adminEmail ? adminEmail.charAt(0).toUpperCase() : "A"}
            </div>
            <div className="overflow-hidden">
              <div className="text-xs font-medium text-[#53414d] truncate">
                {adminEmail || "Admin"}
              </div>
              <div className="text-[10px] text-[#806b76]">Super Admin</div>
            </div>
          </div>
          <AdminLogoutButton />
        </div>
      </div>
    </aside>
  );
}
