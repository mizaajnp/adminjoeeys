"use client";

import { useEffect, useState } from "react";
import type { Order, PaymentRecord, FulfillmentRecord } from "@/types/database";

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
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    fetchOrders();
    const params = new URLSearchParams(window.location.search);
    const initialStatus = params.get("status");
    const initialOrderId = params.get("orderId");
    if (initialStatus) {
      setStatusFilter(initialStatus);
    }
    if (initialOrderId) {
      openOrderDetail(initialOrderId);
    }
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

  async function handleCopy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 1500);
    } catch {
      // ignore clipboard unavailability
    }
  }

  async function handleCheckStatus(orderIdOverride?: string) {
    const id = orderIdOverride || selectedOrderId;
    if (!id) return;
    const fromTableRow = Boolean(orderIdOverride);
    setActionLoading(true);
    if (fromTableRow) setHeaderMessage(null);
    else setActionMessage(null);

    try {
      const res = await fetch(`/api/admin/orders/${id}/check-status`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        const gatewayStatus = data.providerStatus?.status || "diperbarui";
        const msg = `✅ Sinkronisasi Berhasil: Status gateway ${gatewayStatus}`;
        if (fromTableRow) setHeaderMessage(msg);
        else setActionMessage(msg);
        if (selectedOrderId === id) {
          openOrderDetail(id);
        }
        fetchOrders();
      } else {
        const errMsg = `❌ Gagal: ${data.error || "Gagal sinkronisasi status"}`;
        if (fromTableRow) setHeaderMessage(errMsg);
        else setActionMessage(errMsg);
      }
    } catch {
      const errMsg = "❌ Terjadi kesalahan jaringan";
      if (fromTableRow) setHeaderMessage(errMsg);
      else setActionMessage(errMsg);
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
        setHeaderMessage(`❌ ${data.error || "Gagal memproses sinkronisasi"}`);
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
      const res = await fetch(`/api/admin/orders/${selectedOrderId}/retry-fulfillment`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        const fulfillmentStatus = data.fulfillment?.status;
        if (fulfillmentStatus === "SENT") {
          setActionMessage("✅ Pengiriman produk berhasil dikirim ke buyer");
        } else {
          setActionMessage(
            `⚠️ Status fulfillment: ${fulfillmentStatus || "TIDAK DIKETAHUI"}${data.fulfillment?.error ? ` — ${data.fulfillment.error}` : ""}`
          );
        }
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

  const manualReviewCount = orders.filter((o) => o.status === "MANUAL_REVIEW").length;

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
          <h1 className="text-xl font-bold tracking-tight text-[#392c35] font-sans">
            Daftar Pesanan (Orders)
          </h1>
          <p className="text-xs text-[#806b76]">
            Kelola transaksi, pantau status QRISGate, pembayaran &amp; pengembalian stok otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            onClick={fetchOrders}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#fff0f3] text-[#53414d] text-xs font-medium border border-[#efdde2] transition disabled:opacity-50"
          >
            ↻ Refresh
          </button>
          <button
            onClick={handleTriggerReconcile}
            disabled={reconcileLoading}
            className="px-3.5 py-2 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[#53414d] text-xs font-semibold border border-[#efdde2] transition flex items-center gap-2 disabled:opacity-50"
          >
            <span>{reconcileLoading ? "⏳ Memeriksa..." : "🔄 Cek & Auto-Expirekan Lewat Waktu"}</span>
          </button>
        </div>
      </div>

      {headerMessage && (
        <div className="p-3 rounded-xl bg-white border border-[#efdde2] text-[#53414d] text-xs flex items-center justify-between">
          <span>{headerMessage}</span>
          <button onClick={() => setHeaderMessage(null)} className="text-[#806b76] hover:text-[#392c35]">✕</button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-2 rounded-xl bg-white border border-[#efdde2]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "ALL"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Semua
          </button>
          <button
            onClick={() => setStatusFilter("PAYMENT_PENDING")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "PAYMENT_PENDING"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Menunggu Bayar
          </button>
          <button
            onClick={() => setStatusFilter("PAID")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "PAID"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Terbayar
          </button>
          <button
            onClick={() => setStatusFilter("COMPLETED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "COMPLETED"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Selesai
          </button>
          <button
            onClick={() => setStatusFilter("MANUAL_REVIEW")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap flex items-center gap-1.5 ${
              statusFilter === "MANUAL_REVIEW"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            <span>Perlu Review</span>
            {manualReviewCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  statusFilter === "MANUAL_REVIEW"
                    ? "bg-white text-[#b83d64]"
                    : "bg-rose-100 text-rose-700"
                }`}
              >
                {manualReviewCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setStatusFilter("PAYMENT_EXPIRED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "PAYMENT_EXPIRED"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Kedaluwarsa
          </button>
          <button
            onClick={() => setStatusFilter("CANCELLED")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              statusFilter === "CANCELLED"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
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
            className="w-full px-3 py-1.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64]"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-[#806b76]">Memuat data pesanan...</div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white border border-[#efdde2] space-y-3">
          <div className="text-3xl">🧾</div>
          <div className="text-sm font-semibold text-[#53414d]">Belum Ada Pesanan</div>
          <p className="text-xs text-[#806b76] max-w-sm mx-auto">
            {searchQuery
              ? "Tidak ada pesanan yang sesuai dengan kata kunci pencarian Anda."
              : "Pesanan yang dibuat oleh pembeli melalui bot Telegram akan muncul secara otomatis di sini."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#efdde2] bg-white shadow-sm">
          <table className="w-full text-left text-xs text-[#66515e]">
            <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#806b76] font-semibold border-b border-[#efdde2]">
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
            <tbody className="divide-y divide-[#efdde2] font-sans text-xs">
              {filteredOrders.map((ord) => {
                let statusBadge = (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#806b76] border border-[#efdde2] font-mono">
                    {ord.status}
                  </span>
                );

                if (ord.status === "COMPLETED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                      COMPLETED
                    </span>
                  );
                } else if (ord.status === "PAID" || ord.status === "FULFILLING") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#b83d64] border border-[#efdde2] font-mono">
                      {ord.status}
                    </span>
                  );
                } else if (ord.status === "PAYMENT_PENDING") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 font-mono">
                      PENDING
                    </span>
                  );
                } else if (ord.status === "MANUAL_REVIEW") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                      PERLU REVIEW
                    </span>
                  );
                } else if (ord.status === "PAYMENT_EXPIRED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#806b76] border border-[#efdde2] font-mono">
                      EXPIRED
                    </span>
                  );
                } else if (ord.status === "CANCELLED") {
                  statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                      CANCELLED
                    </span>
                  );
                }

                return (
                  <tr key={ord.orderId} className="hover:bg-[#fff0f3]/60 transition">
                    <td className="px-5 py-4 font-mono font-bold text-[#392c35]">
                      #{ord.orderId}
                    </td>
                    <td className="px-5 py-4 font-mono text-[#806b76]">
                      {ord.telegramUserId}
                    </td>
                    <td className="px-5 py-4 font-medium text-[#53414d]">
                      <div className="font-semibold">{ord.productNameSnapshot}</div>
                      <div className="text-[10px] text-[#806b76] font-mono">
                        {ord.quantity ? `${ord.quantity} unit • ` : ""}{ord.productTypeSnapshot}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-bold text-[#392c35]">
                      Rp{ord.amount.toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4">{statusBadge}</td>
                    <td className="px-5 py-4 text-[#806b76] text-[11px]">
                      {new Date(ord.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4 text-right space-x-1.5 whitespace-nowrap">
                      {ord.status === "PAYMENT_PENDING" && (
                        <button
                          onClick={() => handleCheckStatus(ord.orderId)}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#fff0f3] text-[#53414d] text-[11px] font-medium border border-[#efdde2] transition disabled:opacity-50"
                          title="Sinkronkan Status dari Gateway"
                        >
                          🔄 Sync
                        </button>
                      )}
                      <button
                        onClick={() => openOrderDetail(ord.orderId)}
                        className="px-3 py-1.5 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[11px] font-medium text-[#53414d] border border-[#efdde2] transition"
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

      {/* Order Detail Modal  */}
      {selectedOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#392c35]/40 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="order-detail-title" className="w-full max-w-2xl p-6 rounded-2xl bg-white border border-[#efdde2] shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#efdde2] pb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="order-detail-title" className="text-base font-bold text-[#392c35] font-mono break-all">
                    Order #{selectedOrderId}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleCopy("orderId", selectedOrderId)}
                    className="px-2 py-0.5 rounded bg-[#fff0f3] hover:bg-[#f1dbe2] text-[10px] font-medium text-[#53414d] border border-[#efdde2] transition"
                  >
                    {copiedField === "orderId" ? "✓ Disalin" : "Salin"}
                  </button>
                </div>
                <div className="text-xs text-[#806b76]">Detail status pesanan, pembayaran, dan fulfillment</div>
              </div>
              <button
                onClick={() => setSelectedOrderId(null)}
                aria-label="Tutup detail pesanan"
                className="shrink-0 p-2 text-[#806b76] hover:text-[#392c35] text-sm"
              >
                ✕
              </button>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-[#806b76] text-xs">Memuat detail pesanan...</div>
            ) : orderDetail ? (
              <div className="space-y-4 text-xs">
                {actionMessage && (
                  <div className="p-3 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-[#53414d] font-medium">
                    {actionMessage}
                  </div>
                )}

                {/* Section 1: Order Info */}
                <div className="p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] grid grid-cols-1 sm:grid-cols-2 gap-3 [overflow-wrap:anywhere]">
                  <div>
                    <span className="text-[#806b76] text-[11px]">Produk &amp; Jumlah:</span>
                    <div className="font-semibold text-[#392c35] mt-0.5">
                      {orderDetail.order.productNameSnapshot} ({orderDetail.order.quantity || 1} unit)
                    </div>
                  </div>
                  <div>
                    <span className="text-[#806b76] text-[11px]">Total Pembayaran:</span>
                    <div className="font-bold text-[#392c35] mt-0.5">
                      Rp{orderDetail.order.amount.toLocaleString("id-ID")}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#806b76] text-[11px]">Status Pesanan:</span>
                    <div className="font-mono font-bold text-[#b83d64] mt-0.5">
                      {orderDetail.order.status}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#806b76] text-[11px]">Buyer Telegram User ID:</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono text-[#66515e]">
                        {orderDetail.order.telegramUserId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy("userId", orderDetail.order.telegramUserId)}
                        className="px-2 py-0.5 rounded bg-white hover:bg-[#fff0f3] text-[10px] font-medium text-[#53414d] border border-[#efdde2] transition"
                      >
                        {copiedField === "userId" ? "✓ Disalin" : "Salin"}
                      </button>
                    </div>
                  </div>
                  {(orderDetail.order.stockIds || orderDetail.order.stockId) && (
                    <div className="sm:col-span-2">
                      <span className="text-[#806b76] text-[11px]">Stock ID Terkunci ({orderDetail.order.quantity || 1} Unit):</span>
                      <div className="font-mono text-xs text-[#66515e] mt-0.5 bg-white p-2 rounded border border-[#efdde2]">
                        {orderDetail.order.stockIds?.join(", ") || orderDetail.order.stockId}
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="text-[#806b76] text-[11px]">Waktu Order:</span>
                    <div className="text-[#806b76] mt-0.5">
                      {new Date(orderDetail.order.createdAt).toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>

                {/* Section 2: Payment Details */}
                <div className="p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] space-y-2">
                  <div className="font-semibold text-[#66515e]">Status Pembayaran {orderDetail.payment?.provider || "QRISGate"}:</div>
                  {orderDetail.payment ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#806b76] [overflow-wrap:anywhere]">
                      <div>
                        ID Transaksi Gateway:{" "}
                        <span className="text-[#53414d] font-mono">
                          {orderDetail.payment.providerOrderId}
                        </span>
                      </div>
                      <div>
                        Status Payment:{" "}
                        <span className="text-emerald-700 font-mono font-bold">
                          {orderDetail.payment.status}
                        </span>
                      </div>
                      {orderDetail.payment.totalAmount !== undefined && (
                        <div>Total bayar tepat: <span className="font-mono">Rp{orderDetail.payment.totalAmount}</span></div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[#806b76]">Record pembayaran belum dibuat</div>
                  )}
                </div>

                {/* Section 3: Fulfillment Details */}
                <div className="p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] space-y-2">
                  <div className="font-semibold text-[#66515e]">Pengiriman Produk (Fulfillment):</div>
                  {orderDetail.fulfillment ? (
                    <div className="space-y-2 text-[#806b76]">
                      <div className="flex items-center gap-4">
                        <div>
                          Status:{" "}
                          <span className="text-[#53414d] font-bold font-mono">
                            {orderDetail.fulfillment.status}
                          </span>
                        </div>
                        <div>
                          Percobaan:{" "}
                          <span className="text-[#53414d] font-mono">
                            {orderDetail.fulfillment.attempts}x
                          </span>
                        </div>
                      </div>
                      {orderDetail.fulfillment.deliveredPayload && (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[#806b76] text-[11px]">Payload Terkirim ke Buyer:</span>
                            <button
                              type="button"
                              onClick={() => handleCopy("payload", orderDetail.fulfillment!.deliveredPayload!)}
                              className="px-2 py-0.5 rounded bg-white hover:bg-[#fff0f3] text-[10px] font-medium text-[#53414d] border border-[#efdde2] transition"
                            >
                              {copiedField === "payload" ? "✓ Disalin" : "Salin"}
                            </button>
                          </div>
                          <pre className="p-3 rounded-lg bg-white border border-[#efdde2] text-amber-800 font-mono text-xs overflow-x-auto select-all">
                            {orderDetail.fulfillment.deliveredPayload}
                          </pre>
                        </div>
                      )}
                      {orderDetail.fulfillment.error && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                          Error: {orderDetail.fulfillment.error}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[#806b76]">Belum ada proses fulfillment</div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-3 border-t border-[#efdde2]">
                  {orderDetail.order.status === "PAYMENT_PENDING" && orderDetail.payment?.provider === "QRISGATE" && (
                    <div className="text-[11px] text-[#806b76]">
                      Tautan QRISGate kedaluwarsa otomatis setelah batas waktu dan stok dilepas setelah konfirmasi gateway.
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCheckStatus()}
                        disabled={actionLoading}
                        className="px-4 py-2 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[#53414d] font-medium text-xs border border-[#efdde2] transition disabled:opacity-50"
                      >
                        🔄 Cek Status Gateway (Sync)
                      </button>

                      {orderDetail.order.status === "PAYMENT_PENDING" &&
                        orderDetail.payment?.provider !== "QRISGATE" && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder()}
                          disabled={actionLoading}
                          className="px-4 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium text-xs border border-rose-200 transition disabled:opacity-50"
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
                        className="px-4 py-2 rounded-lg bg-[#b83d64] hover:bg-[#9c3054] text-white font-semibold text-xs transition disabled:opacity-50 shadow-sm"
                      >
                        ⚡ Retry Pengiriman Produk
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
