"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  loadRecentWebOrders,
  saveRecentWebOrder,
} from "@/lib/store/recentWebOrders";
import type { PublicWebOrderData } from "@/lib/store/webOrderResponse";

function formatCountdown(expiresAt: number, now: number): string {
  const remainingMs = Math.max(0, expiresAt - now);
  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function WebOrderClient({
  orderId,
  initialToken,
  telegramBotUrl,
  botUsername,
}: {
  orderId: string;
  initialToken: string;
  telegramBotUrl: string;
  botUsername: string;
}) {
  const [token, setToken] = useState(initialToken);
  const [order, setOrder] = useState<PublicWebOrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"amount" | "payload" | "orderId" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (initialToken) {
      setToken(initialToken);
      return;
    }
    const saved = loadRecentWebOrders().find((item) => item.orderId === orderId);
    if (saved?.token) {
      setToken(saved.token);
    } else {
      setLoading(false);
      setErrorMessage("Token akses pesanan tidak ditemukan pada tautan ini.");
    }
  }, [initialToken, orderId]);

  const fetchOrder = useCallback(
    async (mode: "get" | "check", activeToken: string) => {
      if (!activeToken) return;
      if (mode === "check") setChecking(true);
      try {
        const endpoint =
          mode === "check"
            ? `/api/store/orders/${encodeURIComponent(orderId)}/check-status`
            : `/api/store/orders/${encodeURIComponent(orderId)}`;
        const response = await fetch(endpoint, {
          method: mode === "check" ? "POST" : "GET",
          headers: { "x-order-token": activeToken },
          cache: "no-store",
        });
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          warning?: string;
          data?: PublicWebOrderData;
        } | null;

        if (!response.ok || !payload?.data) {
          if (mode === "get") {
            setErrorMessage(payload?.error || "Pesanan tidak ditemukan atau token tidak valid.");
          } else {
            setWarningMessage(payload?.error || "Gagal memeriksa status pembayaran.");
          }
          return;
        }

        setOrder(payload.data);
        setErrorMessage(null);
        setWarningMessage(payload.warning || null);
        saveRecentWebOrder({
          orderId: payload.data.orderId,
          token: activeToken,
          productName: payload.data.productName,
          quantity: payload.data.quantity,
          totalAmount: payload.data.totalAmount,
          createdAt: payload.data.createdAt,
        });
      } catch {
        if (mode === "get") {
          setErrorMessage("Gagal memuat detail pesanan. Periksa koneksi Anda lalu coba muat ulang.");
        } else {
          setWarningMessage("Koneksi terganggu saat memeriksa status pembayaran.");
        }
      } finally {
        setLoading(false);
        setChecking(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    if (!token) return;
    void fetchOrder("get", token);
  }, [token, fetchOrder]);

  useEffect(() => {
    if (!order || order.status !== "PAYMENT_PENDING") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [order]);

  useEffect(() => {
    if (!token || !order) return;
    const isPending = order.status === "PAYMENT_PENDING";
    const isPreparing = order.status === "PAID" || order.status === "FULFILLING";
    if (!isPending && !isPreparing) return;

    const intervalMs = isPreparing ? 2000 : 5000;
    const poll = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchOrder("check", token);
    }, intervalMs);

    const handleVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void fetchOrder("check", token);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [token, order, fetchOrder]);

  async function handleCopy(value: string, key: "amount" | "payload" | "orderId") {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setWarningMessage("Browser memblokir akses clipboard. Silakan salin secara manual.");
    }
  }

  function handleDownloadPayload() {
    if (!order?.deliveredPayload) return;
    const content = [
      `Order ID: ${order.orderId}`,
      `Produk  : ${order.productName} (${order.quantity} unit)`,
      `Total   : Rp${order.totalAmount.toLocaleString("id-ID")}`,
      `----------------------------------------`,
      order.deliveredPayload,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${order.orderId}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <Loader2 size={28} className="animate-spin text-[#1d4ed8]" />
          <h1>Memuat Detail Pesanan...</h1>
          <p>Menghubungkan ke sistem pembayaran untuk Order #{orderId}.</p>
        </div>
      </section>
    );
  }

  if (errorMessage || !order) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <AlertTriangle size={28} className="text-[#dc2626]" />
          <h1>Pesanan Tidak Dapat Dibuka</h1>
          <p>{errorMessage || "Pesanan tidak ditemukan atau akses sudah kedaluwarsa."}</p>
          <div className="order-state-actions">
            <Link href="/#katalog" className="brand-button">
              <ArrowLeft size={15} /> Kembali ke Katalog
            </Link>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
            >
              Bantuan Bot @{botUsername} <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
    );
  }

  const isPending = order.status === "PAYMENT_PENDING";
  const isPreparing = order.status === "PAID" || order.status === "FULFILLING";
  const isCompleted = order.status === "COMPLETED";

  return (
    <section className="brand-container order-shell">
      <div className="order-topbar">
        <Link href="/#katalog" className="order-back-link">
          <ArrowLeft size={15} /> Kembali ke Katalog
        </Link>
        <div className="order-id-pill">
          <span>ORDER ID:</span>
          <code>{order.orderId}</code>
          <button
            type="button"
            onClick={() => void handleCopy(order.orderId, "orderId")}
            aria-label="Salin Order ID"
            className="inline-copy-btn"
          >
            {copiedKey === "orderId" ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </div>
      </div>

      {warningMessage && (
        <div className="checkout-error-box mb-5" role="status">
          {warningMessage}
        </div>
      )}

      {isPending && (
        <div className="order-grid">
          <div className="order-card qris-card">
            <div className="order-card-head">
              <div>
                <span className="telemetry-label">PEMBAYARAN QRIS OTOMATIS</span>
                <h1>Scan Kode QRIS di Bawah Ini</h1>
              </div>
              <span className="countdown-badge">
                <Clock3 size={14} aria-hidden="true" />
                {formatCountdown(order.expiresAt, now)}
              </span>
            </div>

            <div className="qris-frame">
              {order.qrImageBase64 ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={order.qrImageBase64}
                  alt={`Kode QRIS untuk Order ${order.orderId}`}
                  className="qris-image"
                />
              ) : (
                <div className="qris-fallback">
                  <QrCode size={42} />
                  <p>Gambar QR tidak tersedia inline. Gunakan halaman pembayaran QRISGate.</p>
                </div>
              )}
            </div>

            <div className="qris-actions">
              {order.qrImageBase64 && (
                <a
                  href={order.qrImageBase64}
                  download={`QRIS-${order.orderId}.png`}
                  className="secondary-button"
                >
                  <Download size={15} /> Simpan QRIS
                </a>
              )}
              {order.checkoutUrl && (
                <a
                  href={order.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="secondary-button"
                >
                  Halaman QRISGate <ExternalLink size={15} />
                </a>
              )}
            </div>

            <p className="qris-hint">
              Kompatibel dengan BCA mobile, Livin&apos;, BRImo, BNI, GoPay, OVO, DANA, ShopeePay,
              dan seluruh aplikasi berlogo QRIS.
            </p>
          </div>

          <div className="order-card summary-card">
            <span className="telemetry-label">RINGKASAN TAGIHAN</span>
            <h2>{order.productName}</h2>

            <div className="summary-total-box">
              <span>TOTAL BAYAR PERSIS (TERMASUK KODE UNIK)</span>
              <div className="summary-total-row">
                <strong>Rp{order.totalAmount.toLocaleString("id-ID")}</strong>
                <button
                  type="button"
                  onClick={() => void handleCopy(String(order.totalAmount), "amount")}
                  className="copy-pill-btn"
                >
                  {copiedKey === "amount" ? (
                    <>
                      <Check size={14} /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy size={14} /> Salin Nominal
                    </>
                  )}
                </button>
              </div>
              <p>Jangan dibulatkan agar sistem verifikasi membaca mutasi secara otomatis.</p>
            </div>

            <div className="summary-rows">
              <div>
                <span>Jumlah Unit</span>
                <strong>{order.quantity} unit</strong>
              </div>
              <div>
                <span>Harga Produk</span>
                <strong>Rp{order.amount.toLocaleString("id-ID")}</strong>
              </div>
              <div>
                <span>Kode Unik Verifikasi</span>
                <strong>Rp{order.uniqueCode.toLocaleString("id-ID")}</strong>
              </div>
              {order.customerContact && (
                <div>
                  <span>Kontak Pembeli</span>
                  <strong>{order.customerContact}</strong>
                </div>
              )}
            </div>

            <div className="summary-actions">
              <button
                type="button"
                onClick={() => void fetchOrder("check", token)}
                disabled={checking}
                className="checkout-submit-btn"
              >
                {checking ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Memeriksa Pembayaran...
                  </>
                ) : (
                  <>
                    <RefreshCw size={16} />
                    Cek Status Pembayaran
                  </>
                )}
              </button>

              <div className="cancel-confirm-box">
                <p>
                  Tidak jadi membeli? Cukup jangan bayar QRIS ini. Tagihan otomatis kedaluwarsa
                  saat waktu habis dan stok dilepas kembali. Jangan membayar setelah waktu habis.
                </p>
              </div>
            </div>

            <div className="auto-poll-note">
              <ShieldCheck size={15} />
              <span>Halaman ini otomatis memeriksa pembayaran setiap 5 detik.</span>
            </div>
          </div>
        </div>
      )}

      {isPreparing && (
        <div className="order-state-card">
          <Loader2 size={32} className="animate-spin text-[#1d4ed8]" />
          <h1>Pembayaran Terverifikasi!</h1>
          <p>
            Sistem sedang menyiapkan detail produk digital untuk Order{" "}
            <strong>#{order.orderId}</strong>. Mohon tunggu beberapa detik...
          </p>
        </div>
      )}

      {isCompleted && (
        <div className="order-card delivered-card">
          <div className="delivered-head">
            <div className="delivered-badge">
              <CheckCircle2 size={18} />
              <span>PEMBAYARAN DITERIMA &amp; PRODUK SIAP</span>
            </div>
            <span className="delivered-meta">
              {order.productName} · {order.quantity} unit · Rp
              {order.totalAmount.toLocaleString("id-ID")}
            </span>
          </div>

          <h1>Detail Produk Digital Anda</h1>
          <p className="delivered-sub">
            Simpan halaman ini atau segera salin/unduh detail akun di bawah ke tempat yang aman.
          </p>

          {order.claimUrl && (
            <div className="claim-banner">
              <div>
                <span className="telemetry-label">LINK KLAIM UNDANGAN CANVA</span>
                <p className="claim-banner-text">
                  {order.customerEmail ? (
                    <>
                      Email terdaftar: <strong>{order.customerEmail}</strong>. Login ke akun Canva
                      dengan email tersebut sebelum klik klaim.
                    </>
                  ) : (
                    "Buka halaman klaim khusus pesanan Anda untuk mengaktifkan undangan Canva."
                  )}
                </p>
              </div>
              <a href={order.claimUrl} className="brand-button">
                Buka Halaman Klaim Undangan Canva
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="payload-box">
            <div className="payload-box-bar">
              <span>DELIVERED PAYLOAD // {order.orderId}</span>
              <div className="payload-box-actions">
                <button
                  type="button"
                  onClick={() => void handleCopy(order.deliveredPayload || "", "payload")}
                  className="payload-action-btn"
                >
                  {copiedKey === "payload" ? (
                    <>
                      <Check size={14} /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy size={14} /> Salin Semua Data
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPayload}
                  className="payload-action-btn"
                >
                  <Download size={14} /> Download .txt
                </button>
              </div>
            </div>
            <pre className="payload-pre">{order.deliveredPayload || "-"}</pre>
          </div>

          <div className="delivered-footer">
            <Link href="/#katalog" className="brand-button">
              Belanja Produk Lainnya
            </Link>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
            >
              <Send size={15} /> Bantuan via @{botUsername}
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      )}

      {!isPending && !isPreparing && !isCompleted && (
        <div className="order-state-card">
          {order.status === "MANUAL_REVIEW" ? (
            <AlertTriangle size={32} className="text-[#d97706]" />
          ) : (
            <XCircle size={32} className="text-[#dc2626]" />
          )}
          <h1>
            {order.status === "PAYMENT_EXPIRED"
              ? "Batas Waktu Pembayaran Berakhir"
              : order.status === "CANCELLED"
              ? "Pesanan Dibatalkan"
              : "Pesanan Memerlukan Pemeriksaan Admin"}
          </h1>
          <p>
            {order.status === "MANUAL_REVIEW"
              ? `Pembayaran atau pengiriman untuk Order #${order.orderId} memerlukan pengecekan manual. Hubungi support di bot Telegram dengan menyertakan Order ID Anda.`
              : `Order #${order.orderId} berstatus ${order.status}. Anda dapat membuat pesanan baru kapan saja dari katalog.`}
          </p>
          <div className="order-state-actions">
            <Link href="/#katalog" className="brand-button">
              Kembali ke Katalog
            </Link>
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
            >
              Hubungi @{botUsername} <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
