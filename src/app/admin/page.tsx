import Link from "next/link";
import { getData } from "@/lib/firebase/rtdb";
import type { Product, ProductStats, Order } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const products = (await getData<Record<string, Product>>("products")) || {};
  const stats = (await getData<Record<string, ProductStats>>("productStats")) || {};
  const orders = (await getData<Record<string, Order>>("orders")) || {};

  const productList = Object.values(products);
  const orderList = Object.values(orders).sort((a, b) => b.createdAt - a.createdAt);

  const totalProducts = productList.length;
  const activeProducts = productList.filter((p) => p.active).length;

  let totalAvailableStock = 0;
  Object.values(stats).forEach((s) => {
    totalAvailableStock += s.available || 0;
  });

  const totalOrders = orderList.length;
  const paidOrders = orderList.filter(
    (o) => o.status === "PAID" || o.status === "FULFILLING" || o.status === "COMPLETED"
  );
  const pendingOrders = orderList.filter((o) => o.status === "PAYMENT_PENDING");
  const completedOrders = orderList.filter((o) => o.status === "COMPLETED");

  const totalRevenue = paidOrders.reduce((acc, curr) => acc + (curr.amount || 0), 0);

  const lowStockProducts = productList.filter((p) => {
    if (p.type !== "LICENSE_KEY") return false;
    const pStat = stats[p.id];
    return !pStat || (pStat.available || 0) <= 5;
  });

  const recentOrders = orderList.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 tracking-tight">
            Dashboard Utama
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Ringkasan performa penjualan, ketersediaan stok, dan transaksi bot
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium border border-zinc-700/60 transition flex items-center gap-2"
          >
            <span>+ Bulk Paste Stok</span>
          </Link>
          <Link
            href="/admin/products"
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold shadow-sm transition flex items-center gap-2"
          >
            <span>+ Tambah Produk</span>
          </Link>
        </div>
      </div>

      {/* Metric Cards Grid (Stitch Style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Revenue */}
        <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-700 transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Total Pendapatan</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-sm font-bold border border-emerald-500/20">
              Rp
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-100 tracking-tight">
            Rp{totalRevenue.toLocaleString("id-ID")}
          </div>
          <div className="text-[11px] text-emerald-400 font-medium">
            {paidOrders.length} pesanan berhasil terbayar
          </div>
        </div>

        {/* Total Orders */}
        <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-700 transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Total Pesanan</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/20">
              🧾
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-100 tracking-tight">
            {totalOrders}
          </div>
          <div className="text-[11px] text-zinc-400">
            {completedOrders.length} selesai • {pendingOrders.length} menunggu
          </div>
        </div>

        {/* Available Stock */}
        <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-700 transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Stok Akun Tersedia</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center text-sm font-bold border border-purple-500/20">
              📦
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-100 tracking-tight">
            {totalAvailableStock}
          </div>
          <div className="text-[11px] text-zinc-400">
            Siap dikirim instan via QRIS
          </div>
        </div>

        {/* Active Products */}
        <div className="p-5 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-700 transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Katalog Produk Aktif</span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center text-sm font-bold border border-amber-500/20">
              🛍
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-100 tracking-tight">
            {activeProducts} <span className="text-sm font-normal text-zinc-500">/ {totalProducts}</span>
          </div>
          <div className="text-[11px] text-zinc-400">
            Tampil di menu bot Telegram
          </div>
        </div>
      </div>

      {/* 2-Column Content Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Recent Orders */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-200">
              Pesanan Terbaru
            </h2>
            <Link
              href="/admin/orders"
              className="text-xs text-zinc-400 hover:text-white transition"
            >
              Lihat Semua Pesanan &rarr;
            </Link>
          </div>

          <div className="bg-[#121215] border border-[#27272a] rounded-xl overflow-hidden shadow-sm">
            {recentOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Belum ada transaksi pesanan yang tercatat.
              </div>
            ) : (
              <div className="divide-y divide-[#222226]">
                {recentOrders.map((order) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full">
                      Menunggu Bayar
                    </span>
                  );
                  if (order.status === "COMPLETED") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full">
                        Selesai
                      </span>
                    );
                  } else if (order.status === "PAID" || order.status === "FULFILLING") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full">
                        Terbayar
                      </span>
                    );
                  } else if (order.status === "PAYMENT_EXPIRED" || order.status === "CANCELLED") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-zinc-700/20 text-zinc-400 border border-zinc-700/30 rounded-full">
                        {order.status === "PAYMENT_EXPIRED" ? "Kedaluwarsa" : "Batal"}
                      </span>
                    );
                  }

                  const timeStr = new Date(order.createdAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  return (
                    <div
                      key={order.orderId}
                      className="p-4 flex items-center justify-between hover:bg-[#18181b]/50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-zinc-200">
                            #{order.orderId}
                          </span>
                          {statusBadge}
                        </div>
                        <div className="text-xs text-zinc-400">
                          {order.productNameSnapshot} • User: <span className="font-mono">{order.telegramUserId}</span>
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <div className="text-xs font-bold text-zinc-100">
                          Rp{order.amount.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-zinc-500">{timeStr}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Low Stock Alerts & Quick Navigation */}
        <div className="space-y-6">
          {/* Low Stock Warning */}
          {lowStockProducts.length > 0 && (
            <div className="p-5 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <span>⚠️</span> Stok Menipis ({lowStockProducts.length})
                </h3>
                <Link
                  href="/admin/inventory"
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300 underline"
                >
                  Isi Stok &rarr;
                </Link>
              </div>
              <div className="space-y-2">
                {lowStockProducts.slice(0, 4).map((p) => {
                  const currentStock = stats[p.id]?.available || 0;
                  return (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg bg-[#121215] border border-[#27272a] flex items-center justify-between text-xs"
                    >
                      <span className="text-zinc-200 font-medium truncate max-w-[150px]">
                        {p.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[11px]">
                        Sisa: {currentStock}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
              Akses Cepat
            </h3>
            <div className="space-y-2">
              <Link
                href="/admin/products"
                className="p-4 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-600 transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-zinc-200 group-hover:text-white">
                    🛍 Kelola Katalog Produk
                  </div>
                  <span className="text-zinc-500 group-hover:text-zinc-300 text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  Atur nama, harga, deskripsi, dan status produk.
                </div>
              </Link>

              <Link
                href="/admin/inventory"
                className="p-4 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-600 transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-zinc-200 group-hover:text-white">
                    📦 Bulk Upload Stok
                  </div>
                  <span className="text-zinc-500 group-hover:text-zinc-300 text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  Input akun massal via paste atau upload file .txt/.csv.
                </div>
              </Link>

              <Link
                href="/admin/audit-logs"
                className="p-4 rounded-xl bg-[#121215] border border-[#27272a] hover:border-zinc-600 transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-zinc-200 group-hover:text-white">
                    📜 Riwayat Audit Log
                  </div>
                  <span className="text-zinc-500 group-hover:text-zinc-300 text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  Pantau riwayat aksi admin dan mutasi transaksi.
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
