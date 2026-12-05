import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData } from "@/lib/firebase/rtdb";
import type { Product, ProductStats, Order } from "@/types/database";

export const dynamic = "force-dynamic";

const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toJakartaDateKey(timestamp: number): string {
  return jakartaDateFormatter.format(new Date(timestamp));
}

export default async function AdminDashboardPage() {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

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
  const manualReviewOrders = orderList.filter((o) => o.status === "MANUAL_REVIEW");

  const totalRevenue = paidOrders.reduce((acc, curr) => acc + (curr.amount || 0), 0);

  const todayKey = toJakartaDateKey(Date.now());
  const todayPaidOrders = paidOrders.filter(
    (o) => toJakartaDateKey(o.paidAt || o.createdAt) === todayKey
  );
  const todayRevenue = todayPaidOrders.reduce((acc, curr) => acc + (curr.amount || 0), 0);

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
          <h1 className="text-2xl font-bold text-[#392c35] tracking-tight">
            Dashboard Utama
          </h1>
          <p className="text-xs text-[#806b76] mt-1">
            Ringkasan performa penjualan, ketersediaan stok, dan transaksi bot
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="px-3.5 py-2 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[#53414d] text-xs font-medium border border-[#efdde2] transition flex items-center gap-2"
          >
            <span>+ Bulk Paste Stok</span>
          </Link>
          <Link
            href="/admin/products"
            className="px-3.5 py-2 rounded-lg bg-[#b83d64] hover:bg-[#9c3054] text-white text-xs font-semibold shadow-sm transition flex items-center gap-2"
          >
            <span>+ Tambah Produk</span>
          </Link>
        </div>
      </div>

      {/* Metric Cards Grid  */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Revenue */}
        <div className="p-5 rounded-xl bg-white border border-[#efdde2] hover:border-[#efdde2] transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#806b76]">Total Pendapatan</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center text-sm font-bold border border-emerald-200">
              Rp
            </div>
          </div>
          <div className="text-2xl font-bold text-[#392c35] tracking-tight">
            Rp{totalRevenue.toLocaleString("id-ID")}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium">
            Hari ini: Rp{todayRevenue.toLocaleString("id-ID")} ({todayPaidOrders.length} lunas)
          </div>
        </div>

        {/* Total Orders */}
        <div className="p-5 rounded-xl bg-white border border-[#efdde2] hover:border-[#efdde2] transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#806b76]">Total Pesanan</span>
            <div className="w-8 h-8 rounded-lg bg-[#fff0f3] text-[#b83d64] flex items-center justify-center text-sm font-bold border border-[#efdde2]">
              🧾
            </div>
          </div>
          <div className="text-2xl font-bold text-[#392c35] tracking-tight">
            {totalOrders}
          </div>
          <div className="text-[11px] text-[#806b76]">
            {completedOrders.length} selesai • {pendingOrders.length} menunggu • {todayPaidOrders.length} lunas hari ini
          </div>
        </div>

        {/* Available Stock */}
        <div className="p-5 rounded-xl bg-white border border-[#efdde2] hover:border-[#efdde2] transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#806b76]">Stok Akun Tersedia</span>
            <div className="w-8 h-8 rounded-lg bg-[#fff0f3] text-[#b83d64] flex items-center justify-center text-sm font-bold border border-[#efdde2]">
              📦
            </div>
          </div>
          <div className="text-2xl font-bold text-[#392c35] tracking-tight">
            {totalAvailableStock}
          </div>
          <div className="text-[11px] text-[#806b76]">
            Siap dikirim instan via QRIS
          </div>
        </div>

        {/* Active Products */}
        <div className="p-5 rounded-xl bg-white border border-[#efdde2] hover:border-[#efdde2] transition space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#806b76]">Katalog Produk Aktif</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center text-sm font-bold border border-amber-200">
              🛍
            </div>
          </div>
          <div className="text-2xl font-bold text-[#392c35] tracking-tight">
            {activeProducts} <span className="text-sm font-normal text-[#806b76]">/ {totalProducts}</span>
          </div>
          <div className="text-[11px] text-[#806b76]">
            Tampil di menu bot Telegram
          </div>
        </div>
      </div>

      {/* 2-Column Content Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Recent Orders */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#53414d]">
              Pesanan Terbaru
            </h2>
            <Link
              href="/admin/orders"
              className="text-xs text-[#806b76] hover:text-[#392c35] transition"
            >
              Lihat Semua Pesanan &rarr;
            </Link>
          </div>

          <div className="bg-white border border-[#efdde2] rounded-xl overflow-hidden shadow-sm">
            {recentOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#806b76]">
                Belum ada transaksi pesanan yang tercatat.
              </div>
            ) : (
              <div className="divide-y divide-[#efdde2]">
                {recentOrders.map((order) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded-full">
                      Menunggu Bayar
                    </span>
                  );
                  if (order.status === "COMPLETED") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">
                        Selesai
                      </span>
                    );
                  } else if (order.status === "PAID" || order.status === "FULFILLING") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#fff0f3] text-[#b83d64] border border-[#efdde2] rounded-full">
                        Terbayar
                      </span>
                    );
                  } else if (order.status === "MANUAL_REVIEW") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-full">
                        Perlu Review
                      </span>
                    );
                  } else if (order.status === "PAYMENT_EXPIRED" || order.status === "CANCELLED") {
                    statusBadge = (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#fff0f3] text-[#806b76] border border-[#efdde2] rounded-full">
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
                    <Link
                      key={order.orderId}
                      href={`/admin/orders?orderId=${encodeURIComponent(order.orderId)}`}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#fff0f3]/60 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#53414d] break-all">
                            #{order.orderId}
                          </span>
                          {statusBadge}
                        </div>
                        <div className="text-xs text-[#806b76] break-words">
                          {order.productNameSnapshot} • User: <span className="font-mono">{order.telegramUserId}</span>
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0 space-y-1">
                        <div className="text-xs font-bold text-[#392c35]">
                          Rp{order.amount.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-[#806b76]">{timeStr}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Manual Review, Low Stock Alerts & Quick Navigation */}
        <div className="space-y-6">
          {/* Manual Review Alert */}
          {manualReviewOrders.length > 0 && (
            <div className="p-5 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                  <span>🚨</span> Perlu Review ({manualReviewOrders.length})
                </h3>
                <Link
                  href="/admin/orders?status=MANUAL_REVIEW"
                  className="text-[11px] font-medium text-rose-800 underline"
                >
                  Tinjau &rarr;
                </Link>
              </div>
              <div className="space-y-2">
                {manualReviewOrders.slice(0, 4).map((ord) => (
                  <Link
                    key={ord.orderId}
                    href={`/admin/orders?orderId=${encodeURIComponent(ord.orderId)}`}
                    className="p-2.5 rounded-lg bg-white border border-rose-200 flex items-center justify-between gap-2 text-xs hover:bg-rose-50/50 transition"
                  >
                    <span className="text-[#53414d] font-mono font-medium truncate">
                      #{ord.orderId}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[11px] shrink-0">
                      Rp{ord.amount.toLocaleString("id-ID")}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Low Stock Warning */}
          {lowStockProducts.length > 0 && (
            <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                  <span>⚠️</span> Stok Menipis ({lowStockProducts.length})
                </h3>
                <Link
                  href="/admin/inventory"
                  className="text-[11px] font-medium text-amber-800 hover:text-amber-800 underline"
                >
                  Isi Stok &rarr;
                </Link>
              </div>
              <div className="space-y-2">
                {lowStockProducts.slice(0, 4).map((p) => {
                  const currentStock = stats[p.id]?.available || 0;
                  return (
                    <Link
                      key={p.id}
                      href={`/admin/inventory?productId=${encodeURIComponent(p.id)}`}
                      className="p-2.5 rounded-lg bg-white border border-[#efdde2] flex items-center justify-between text-xs hover:bg-[#fff0f3]/50 transition"
                    >
                      <span className="text-[#53414d] font-medium truncate max-w-[150px]">
                        {p.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                        Sisa: {currentStock}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#806b76] uppercase tracking-wider">
              Akses Cepat
            </h3>
            <div className="space-y-2">
              <Link
                href="/admin/products"
                className="p-4 rounded-xl bg-white border border-[#efdde2] hover:border-[#d9a6b8] transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-[#53414d] group-hover:text-[#392c35]">
                    🛍 Kelola Katalog Produk
                  </div>
                  <span className="text-[#806b76] group-hover:text-[#66515e] text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-[#806b76] mt-1">
                  Atur nama, harga, deskripsi, dan status produk.
                </div>
              </Link>

              <Link
                href="/admin/inventory"
                className="p-4 rounded-xl bg-white border border-[#efdde2] hover:border-[#d9a6b8] transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-[#53414d] group-hover:text-[#392c35]">
                    📦 Bulk Upload Stok
                  </div>
                  <span className="text-[#806b76] group-hover:text-[#66515e] text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-[#806b76] mt-1">
                  Input akun massal via paste atau upload file .txt/.csv.
                </div>
              </Link>

              <Link
                href="/admin/audit-logs"
                className="p-4 rounded-xl bg-white border border-[#efdde2] hover:border-[#d9a6b8] transition block group"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-[#53414d] group-hover:text-[#392c35]">
                    📜 Riwayat Audit Log
                  </div>
                  <span className="text-[#806b76] group-hover:text-[#66515e] text-xs">&rarr;</span>
                </div>
                <div className="text-[11px] text-[#806b76] mt-1">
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
