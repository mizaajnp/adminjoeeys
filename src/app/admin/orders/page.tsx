"use client";

import { useEffect, useState } from "react";
import type { Order, PaymentRecord, FulfillmentRecord, OrderStatus } from "@/types/database";

interface OrderDetailResponse {
  order: Order;
  payment: PaymentRecord | null;
  fulfillment: FulfillmentRecord | null;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<OrderDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const [headerMessage, setHeaderMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchOrders();
  }, []);

  async function fetchOrders() {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/orders");
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch (err) {
      console.error("Gagal memuat pesanan:", err);
    } finally {
      setLoading(false);
    }
  }

  async function openOrderDetail(orderId: string) {
    setSelectedOrderId(orderId);
    setDetailLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setOrderDetail(data);
      }
    } catch (err) {
      console.error("Gagal memuat detail pesanan:", err);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCheckStatus() {
    if (!selectedOrderId) return;
    setActionLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${selectedOrderId}/sync`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(`✅ Sinkronisasi Berhasil: Status pesanan ${data.order?.status}`);
        openOrderDetail(selectedOrderId);
        fetchOrders();
      } else {
        setActionMessage(`❌ Gagal: ${data.error || "Gagal sinkronisasi status"}`);
      }
    } catch {
      setActionMessage("❌ Terjadi kesalahan jaringan");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelOrder(orderIdToCancel?: string) {
    const id = orderIdToCancel || selectedOrderId;
    if (!id) return;

    if (!confirm(`Yakin ingin membatalkan pesanan #${id} dan mengembalikan stoknya ke status Tersedia (AVAILABLE)?`)) {
      return;
    }

    setActionLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(`✅ ${data.message || "Pesanan berhasil dibatalkan dan stok dikembalikan."}`);
        if (selectedOrderId === id) {
          openOrderDetail(id);
        }
        fetchOrders();
      } else {
        setActionMessage(`❌ Gagal: ${data.error || "Gagal membatalkan pesanan"}`);
      }
    } catch {
      setActionMessage("❌ Terjadi kesalahan jaringan");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleTriggerReconcile() {
    setReconcileLoading(true);
    setHeaderMessage(null);
    try {
      const res = await fetch("/api/admin/orders/reconcile", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setHeaderMessage(`✅ ${data.message}`);
        fetchOrders();
      } else {
        setHeaderMessage(`❌ ${data.error || "Gagal memproses auto-expire"}`);
      }
    } catch {
      setHeaderMessage("❌ Terjadi kesalahan saat memeriksa pesanan");
    } finally {
      setReconcileLoading(false);
    }
  }

  async function handleRetryFulfillment() {
    if (!selectedOrderId) return;
    setActionLoading(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${selectedOrderId}/retry`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage("✅ Pengiriman produk berhasil dikirim ulang ke buyer");
        openOrderDetail(selectedOrderId);
        fetchOrders();
      } else {
        setActionMessage(`❌ Gagal: ${data.error || "Gagal mengirim ulang produk"}`);
      }
    } catch {
      setActionMessage("❌ Terjadi kesalahan jaringan");
    } finally {
      setActionLoading(false);
    }
  }

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = statusFilter === "ALL" || o.status === statusFilter;
    const matchesSearch =
      o.orderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.telegramUserId.includes(searchQuery) ||
      o.productNameSnapshot.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100 font-sans">
            Daftar Pesanan (Orders)
          </h1>
          <p className="text-xs text-zinc-400">
            Kelola transaksi, pantau status Midtrans QRIS, pembatalan &amp; pengembalian stok otomatis.
          </p>
        </div>

        <button
          onClick={handleTriggerReconcile}
          disabled={reconcileLoading}
          className="px-3.5 py-2 rounded-lg bg-[#18181b] hover:bg-zinc-800 text-zinc-200 text-xs font-semibold border border-[#27272a] transition flex items-center gap-2 self-start disabled:opacity-50"
        >
          <span>{reconcileLoading ? "⏳ Memeriksa..." : "🔄 Cek & Auto-Expirekan Lewat Waktu"}</span>
        </button>
      </div>

      {headerMessage && (
        <div className="p-3 rounded-xl bg-[#121215] border border-zinc-700 text-zinc-200 text-xs flex items-center justify-between">
          <span>{headerMessage}</span>
          <button onClick={() => setHeaderMessage(null)} className="text-zinc-500 hover:text-white">✕</button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-2 rounded-xl bg-[#121215] border border-[#27272a]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "ALL"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Semua
          </button>
          <button
            onClick={() => setStatusFilter("PAYMENT_PENDING")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "PAYMENT_PENDING"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Menunggu Bayar
          </button>
          <button
            onClick={() => setStatusFilter("PAID")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "PAID"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Terbayar
          </button>
          <button
            onClick={() => setStatusFilter("COMPLETED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "COMPLETED"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Selesai
          </button>
          <button
            onClick={() => setStatusFilter("PAYMENT_EXPIRED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "PAYMENT_EXPIRED"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Kedaluwarsa
          </button>
          <button
            onClick={() => setStatusFilter("CANCELLED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "CANCELLED"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Dibatalkan
          </button>
        </div>

        <div className="w-full lg:w-72">
          <input
            type="text"
            placeholder="Cari Order ID / User ID / Produk..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-zinc-500">Memuat data pesanan...</div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-[#121215] border border-[#27272a] space-y-3">
          <div className="text-3xl">🧾</div>
          <div className="text-sm font-semibold text-zinc-200">Belum Ada Pesanan</div>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto">
            {searchQuery
              ? "Tidak ada pesanan yang sesuai dengan kata kunci pencarian Anda."
              : "Pesanan yang dibuat oleh pembeli melalui bot Telegram akan muncul secara otomatis di sini."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#27272a] bg-[#121215] shadow-sm">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-[#0e0e11] text-[11px] uppercase tracking-wider text-zinc-400 font-semibold border-b border-[#27272a]">
              <tr>
                <th className="px-5 py-3.5">Order ID</th>
                <th className="px-5 py-3.5">Buyer Telegram ID</th>
                <th className="px-5 py-3.5">Produk</th>
                <th className="px-5 py-3.5">Total Nominal</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Waktu Order</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222226] font-sans text-xs">
              {filteredOrders.map((ord) => {
                let statusBadge = (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-700/20 text-zinc-400 border border-zinc-700/30 font-mono">
                    {ord.status}
                  </span>
                );

                if (ord.status === "COMPLETED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                      COMPLETED
                    </span>
                  );
                } else if (ord.status === "PAID" || ord.status === "FULFILLING") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono">
                      {ord.status}
                    </span>
                  );
                } else if (ord.status === "PAYMENT_PENDING") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
                      PENDING
                    </span>
                  );
                } else if (ord.status === "PAYMENT_EXPIRED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20 font-mono">
                      EXPIRED
                    </span>
                  );
                } else if (ord.status === "CANCELLED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">
                      CANCELLED
                    </span>
                  );
                }

                return (
                  <tr key={ord.orderId} className="hover:bg-[#18181b]/50 transition">
                    <td className="px-5 py-4 font-mono font-bold text-zinc-100">
                      #{ord.orderId}
                    </td>
                    <td className="px-5 py-4 font-mono text-zinc-400">
                      {ord.telegramUserId}
                    </td>
                    <td className="px-5 py-4 font-medium text-zinc-200">
                      <div className="font-semibold">{ord.productNameSnapshot}</div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        {ord.quantity ? `${ord.quantity} unit • ` : ""}{ord.productTypeSnapshot}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-bold text-zinc-100">
                      Rp{ord.amount.toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4">{statusBadge}</td>
                    <td className="px-5 py-4 text-zinc-400 text-[11px]">
                      {new Date(ord.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4 text-right space-x-1.5">
                      {ord.status === "PAYMENT_PENDING" && (
                        <button
                          onClick={() => handleCancelOrder(ord.orderId)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-medium border border-rose-500/20 transition"
                          title="Batalkan & Kembalikan Stok"
                        >
                          ✕ Batal
                        </button>
                      )}
                      <button
                        onClick={() => openOrderDetail(ord.orderId)}
                        className="px-3 py-1.5 rounded-lg bg-[#1a1a1e] hover:bg-zinc-700 text-[11px] font-medium text-zinc-200 border border-[#2e2e33] transition"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Detail Modal (Stitch Style) */}
      {selectedOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl p-6 rounded-2xl bg-[#121215] border border-[#27272a] shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#222226] pb-3">
              <div>
                <h2 className="text-base font-bold text-zinc-100 font-mono">
                  Order #{selectedOrderId}
                </h2>
                <div className="text-xs text-zinc-400">Detail status pesanan, pembayaran, dan fulfillment</div>
              </div>
              <button
                onClick={() => setSelectedOrderId(null)}
                className="text-zinc-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-zinc-500 text-xs">Memuat detail pesanan...</div>
            ) : orderDetail ? (
              <div className="space-y-4 text-xs">
                {actionMessage && (
                  <div className="p-3 rounded-xl bg-[#0a0a0c] border border-[#27272a] text-zinc-200 font-medium">
                    {actionMessage}
                  </div>
                )}

                {/* Section 1: Order Info */}
                <div className="p-4 rounded-xl bg-[#0a0a0c] border border-[#27272a] grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-zinc-500 text-[11px]">Produk &amp; Jumlah:</span>
                    <div className="font-semibold text-zinc-100 mt-0.5">
                      {orderDetail.order.productNameSnapshot} ({orderDetail.order.quantity || 1} unit)
                    </div>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[11px]">Total Pembayaran:</span>
                    <div className="font-bold text-zinc-100 mt-0.5">
                      Rp{orderDetail.order.amount.toLocaleString("id-ID")}
                    </div>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[11px]">Status Pesanan:</span>
                    <div className="font-mono font-bold text-blue-400 mt-0.5">
                      {orderDetail.order.status}
                    </div>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[11px]">Buyer Telegram User ID:</span>
                    <div className="font-mono text-zinc-300 mt-0.5">
                      {orderDetail.order.telegramUserId}
                    </div>
                  </div>
                  {(orderDetail.order.stockIds || orderDetail.order.stockId) && (
                    <div className="col-span-2">
                      <span className="text-zinc-500 text-[11px]">Stock ID Terkunci ({orderDetail.order.quantity || 1} Unit):</span>
                      <div className="font-mono text-xs text-zinc-300 mt-0.5 bg-[#121215] p-2 rounded border border-[#222226]">
                        {orderDetail.order.stockIds?.join(", ") || orderDetail.order.stockId}
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="text-zinc-500 text-[11px]">Waktu Order:</span>
                    <div className="text-zinc-400 mt-0.5">
                      {new Date(orderDetail.order.createdAt).toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>

                {/* Section 2: Payment Details */}
                <div className="p-4 rounded-xl bg-[#0a0a0c] border border-[#27272a] space-y-2">
                  <div className="font-semibold text-zinc-300">Status Pembayaran Midtrans QRIS:</div>
                  {orderDetail.payment ? (
                    <div className="grid grid-cols-2 gap-2 text-zinc-400">
                      <div>
                        Provider Order ID:{" "}
                        <span className="text-zinc-200 font-mono">
                          {orderDetail.payment.providerOrderId}
                        </span>
                      </div>
                      <div>
                        Status Payment:{" "}
                        <span className="text-emerald-400 font-mono font-bold">
                          {orderDetail.payment.status}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-zinc-500">Record pembayaran belum dibuat</div>
                  )}
                </div>

                {/* Section 3: Fulfillment Details */}
                <div className="p-4 rounded-xl bg-[#0a0a0c] border border-[#27272a] space-y-2">
                  <div className="font-semibold text-zinc-300">Pengiriman Produk (Fulfillment):</div>
                  {orderDetail.fulfillment ? (
                    <div className="space-y-2 text-zinc-400">
                      <div className="flex items-center gap-4">
                        <div>
                          Status:{" "}
                          <span className="text-zinc-200 font-bold font-mono">
                            {orderDetail.fulfillment.status}
                          </span>
                        </div>
                        <div>
                          Percobaan:{" "}
                          <span className="text-zinc-200 font-mono">
                            {orderDetail.fulfillment.attempts}x
                          </span>
                        </div>
                      </div>
                      {orderDetail.fulfillment.deliveredPayload && (
                        <div>
                          <div className="text-zinc-500 text-[11px] mb-1">Payload Terkirim ke Buyer:</div>
                          <pre className="p-3 rounded-lg bg-[#121215] border border-[#27272a] text-amber-300 font-mono text-xs overflow-x-auto select-all">
                            {orderDetail.fulfillment.deliveredPayload}
                          </pre>
                        </div>
                      )}
                      {orderDetail.fulfillment.error && (
                        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                          Error: {orderDetail.fulfillment.error}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-zinc-500">Belum ada proses fulfillment</div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#222226]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCheckStatus}
                      disabled={actionLoading}
                      className="px-4 py-2 rounded-lg bg-[#1a1a1e] hover:bg-zinc-800 text-zinc-200 font-medium text-xs border border-[#27272a] transition disabled:opacity-50"
                    >
                      🔄 Cek Status Midtrans (Sync)
                    </button>

                    {orderDetail.order.status === "PAYMENT_PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder()}
                        disabled={actionLoading}
                        className="px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 font-medium text-xs border border-rose-500/30 transition disabled:opacity-50"
                      >
                        ❌ Batalkan &amp; Kembalikan Stok
                      </button>
                    )}
                  </div>

                  {(orderDetail.order.status === "PAID" ||
                    orderDetail.order.status === "MANUAL_REVIEW" ||
                    orderDetail.fulfillment?.status === "FAILED") && (
                    <button
                      type="button"
                      onClick={handleRetryFulfillment}
                      disabled={actionLoading}
                      className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition disabled:opacity-50 shadow-sm"
                    >
                      ⚡ Retry Pengiriman Produk
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
