"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Clock3,
  FileDown,
  KeyRound,
  Loader2,
  MessageSquareText,
  Minus,
  Plus,
  QrCode,
  Send,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  loadRecentWebOrders,
  saveRecentWebOrder,
  type RecentWebOrderEntry,
} from "@/lib/store/recentWebOrders";
import type { ProductType } from "@/types/database";

export interface CatalogProductItem {
  id: string;
  name: string;
  description: string;
  price: number;
  type: ProductType;
  availableStock: number;
  requiresEmail?: boolean;
}

const PRODUCT_TYPES: Record<
  ProductType,
  { label: string; icon: typeof KeyRound }
> = {
  LICENSE_KEY: { label: "AKUN & LISENSI", icon: KeyRound },
  TEXT: { label: "AKSES DIGITAL", icon: MessageSquareText },
  TELEGRAM_FILE: { label: "FILE DIGITAL", icon: FileDown },
};

export default function ProductCatalog({
  products,
  telegramBotUrl,
  botUsername,
}: {
  products: CatalogProductItem[];
  telegramBotUrl: string;
  botUsername: string;
}) {
  const router = useRouter();
  const [recentOrders, setRecentOrders] = useState<RecentWebOrderEntry[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<CatalogProductItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [customerContact, setCustomerContact] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setRecentOrders(loadRecentWebOrders());
  }, []);

  useEffect(() => {
    if (!selectedProduct) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setSelectedProduct(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedProduct, submitting]);

  const maxQtyForSelected = selectedProduct
    ? selectedProduct.type === "LICENSE_KEY" && !selectedProduct.requiresEmail
      ? Math.max(1, Math.min(20, selectedProduct.availableStock))
      : 20
    : 1;

  function openCheckoutModal(product: CatalogProductItem) {
    setSelectedProduct(product);
    setQuantity(1);
    setCustomerContact("");
    setCustomerEmail("");
    setErrorMessage(null);
  }

  function closeModal() {
    if (submitting) return;
    setSelectedProduct(null);
    setErrorMessage(null);
  }

  function updateQty(nextValue: number) {
    const clamped = Math.max(1, Math.min(maxQtyForSelected, Math.floor(nextValue || 1)));
    setQuantity(clamped);
  }

  async function handleCheckoutSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedProduct || submitting) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const normalizedEmail = customerEmail.trim().toLowerCase();
      const response = await fetch("/api/store/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct.id,
          quantity,
          ...(selectedProduct.requiresEmail
            ? { customerEmail: normalizedEmail, customerContact: normalizedEmail }
            : { customerContact: customerContact.trim() || null }),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        data?: {
          orderId: string;
          accessToken: string;
          productName: string;
          quantity: number;
          totalAmount: number;
          createdAt: number;
        };
      } | null;

      if (!response.ok || !payload?.data?.orderId || !payload.data.accessToken) {
        if (payload?.error?.includes("Email akun Canva wajib")) {
          setSelectedProduct((prev) =>
            prev ? { ...prev, requiresEmail: true } : prev
          );
          if (!customerEmail && customerContact.includes("@")) {
            setCustomerEmail(customerContact.trim());
          }
        }
        setErrorMessage(
          payload?.error || "Checkout gagal diproses. Silakan coba beberapa saat lagi."
        );
        setSubmitting(false);
        return;
      }

      saveRecentWebOrder({
        orderId: payload.data.orderId,
        token: payload.data.accessToken,
        productName: payload.data.productName,
        quantity: payload.data.quantity,
        totalAmount: payload.data.totalAmount,
        createdAt: payload.data.createdAt,
      });

      router.push(
        `/order/${payload.data.orderId}?token=${encodeURIComponent(payload.data.accessToken)}`
      );
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Periksa koneksi internet Anda.");
      setSubmitting(false);
    }
  }

  return (
    <>
      {recentOrders.length > 0 && (
        <div className="recent-orders-bar" aria-label="Riwayat pesanan web terakhir">
          <div className="recent-orders-head">
            <Clock3 size={14} aria-hidden="true" />
            <span>PESANAN WEB TERAKHIR DI BROWSER INI</span>
          </div>
          <div className="recent-orders-list">
            {recentOrders.slice(0, 3).map((item) => (
              <Link
                key={item.orderId}
                href={`/order/${item.orderId}?token=${encodeURIComponent(item.token)}`}
                className="recent-order-chip"
              >
                <span className="recent-order-id">#{item.orderId.slice(-8)}</span>
                <span className="recent-order-name">
                  {item.productName} ({item.quantity}x)
                </span>
                <strong>Rp{item.totalAmount.toLocaleString("id-ID")}</strong>
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {products.length === 0 ? (
        <div className="catalog-empty">
          <span className="empty-icon">
            <ShoppingBag size={26} strokeWidth={1.75} />
          </span>
          <h3>Katalog produk sedang diperbarui.</h3>
          <p>
            Saat ini belum ada produk aktif yang ditampilkan. Silakan periksa kembali secara
            berkala atau buka bot Telegram.
          </p>
          <a
            href={telegramBotUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-button"
          >
            Cek di Telegram <ArrowUpRight size={15} />
          </a>
        </div>
      ) : (
        <div className="product-grid">
          {products.map((product) => {
            const stock = product.availableStock;
            const isLimited = product.type === "LICENSE_KEY" && !product.requiresEmail;
            const soldOut = isLimited && stock === 0;
            const isTelegramOnly = product.type === "TELEGRAM_FILE";
            const type = PRODUCT_TYPES[product.type];
            const ProductIcon = type.icon;
            const productOrderUrl = soldOut
              ? telegramBotUrl
              : `${telegramBotUrl}?start=prod_${encodeURIComponent(product.id)}`;

            return (
              <article key={product.id} className="product-card">
                <div className="product-card-top">
                  <span className="product-icon">
                    <ProductIcon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span
                    className={`stock-badge ${
                      soldOut
                        ? "stock-empty"
                        : isLimited && stock <= 5
                        ? "stock-low"
                        : "stock-ready"
                    }`}
                  >
                    <span aria-hidden="true" />
                    {!isLimited
                      ? "SELALU TERSEDIA"
                      : soldOut
                      ? "STOK HABIS"
                      : stock <= 5
                      ? `TERSISA ${stock}`
                      : `TERSEDIA · ${stock}`}
                  </span>
                </div>

                <div className="product-info">
                  <span className="product-category">{type.label}</span>
                  <h3>{product.name}</h3>
                  <p>
                    {product.description ||
                      "Produk digital siap pakai dengan pembayaran QRIS dan pengiriman otomatis."}
                  </p>
                </div>

                <div className="product-card-bottom">
                  <div>
                    <span className="price-label">HARGA SATUAN</span>
                    <strong>Rp{product.price.toLocaleString("id-ID")}</strong>
                  </div>

                  {soldOut ? (
                    <a
                      href={productOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="product-buy product-check"
                      aria-label={`Cek stok ${product.name} di Telegram`}
                    >
                      Cek di Bot
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : isTelegramOnly ? (
                    <a
                      href={productOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="product-buy"
                      aria-label={`Order ${product.name} melalui bot Telegram`}
                    >
                      Order via Bot
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCheckoutModal(product)}
                      className="product-buy"
                      aria-label={`Beli langsung ${product.name} di web`}
                    >
                      Beli Sekarang
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedProduct && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            className="checkout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-modal-title"
          >
            <div className="checkout-modal-header">
              <div>
                <span className="telemetry-label">CHECKOUT LANGSUNG VIA WEB</span>
                <h3 id="checkout-modal-title">{selectedProduct.name}</h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="modal-close-btn"
                aria-label="Tutup dialog checkout"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="checkout-modal-body">
              <div className="checkout-meta-row">
                <div>
                  <span className="checkout-field-label">KATEGORI</span>
                  <strong>{PRODUCT_TYPES[selectedProduct.type].label}</strong>
                </div>
                <div>
                  <span className="checkout-field-label">HARGA SATUAN</span>
                  <strong>Rp{selectedProduct.price.toLocaleString("id-ID")}</strong>
                </div>
                <div>
                  <span className="checkout-field-label">KETERSEDIAAN</span>
                  <strong>
                    {selectedProduct.requiresEmail
                      ? "Auto-Claim Canva"
                      : selectedProduct.type === "LICENSE_KEY"
                      ? `${selectedProduct.availableStock} unit siap`
                      : "Selalu tersedia"}
                  </strong>
                </div>
              </div>

              <div className="checkout-field">
                <label htmlFor="checkout-qty" className="checkout-field-label">
                  JUMLAH UNIT (MAKS {maxQtyForSelected})
                </label>
                <div className="qty-stepper">
                  <button
                    type="button"
                    onClick={() => updateQty(quantity - 1)}
                    disabled={submitting || quantity <= 1}
                    aria-label="Kurangi jumlah"
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    id="checkout-qty"
                    type="number"
                    min={1}
                    max={maxQtyForSelected}
                    value={quantity}
                    disabled={submitting}
                    onChange={(event) => updateQty(Number(event.target.value))}
                  />
                  <button
                    type="button"
                    onClick={() => updateQty(quantity + 1)}
                    disabled={submitting || quantity >= maxQtyForSelected}
                    aria-label="Tambah jumlah"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              {selectedProduct.requiresEmail ? (
                <div className="checkout-field">
                  <label htmlFor="checkout-email" className="checkout-field-label">
                    EMAIL AKUN CANVA (WAJIB)
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    maxLength={150}
                    value={customerEmail}
                    disabled={submitting}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    placeholder="nama@email.com"
                    className="checkout-input"
                  />
                  <p className="checkout-help">
                    Email ini dicatat untuk verifikasi member Canva tim dan membuka link klaim
                    undangan sekali pakai setelah pembayaran QRIS terkonfirmasi.
                  </p>
                </div>
              ) : (
                <div className="checkout-field">
                  <label htmlFor="checkout-contact" className="checkout-field-label">
                    KONTAK PEMBELI (OPSIONAL — WA / EMAIL / @TELEGRAM)
                  </label>
                  <input
                    id="checkout-contact"
                    type="text"
                    maxLength={100}
                    value={customerContact}
                    disabled={submitting}
                    onChange={(event) => setCustomerContact(event.target.value)}
                    placeholder="Contoh: 0812xxx / nama@email.com / @username"
                    className="checkout-input"
                  />
                  <p className="checkout-help">
                    Hanya digunakan untuk mempermudah bantuan admin jika dibutuhkan. Detail produk
                    tetap tampil langsung di halaman order setelah QRIS dibayar.
                  </p>
                </div>
              )}

              <div className="checkout-summary-box">
                <div className="checkout-summary-line">
                  <span>Subtotal ({quantity} unit)</span>
                  <strong>Rp{(selectedProduct.price * quantity).toLocaleString("id-ID")}</strong>
                </div>
                <p className="checkout-unique-note">
                  Kode unik verifikasi otomatis (Rp1–Rp999) akan ditambahkan oleh QRISGate pada
                  halaman pembayaran berikutnya.
                </p>
              </div>

              {errorMessage && (
                <div className="checkout-error-box" role="alert">
                  {errorMessage}
                </div>
              )}

              <button type="submit" disabled={submitting} className="checkout-submit-btn">
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    Membuat Tagihan QRIS...
                  </>
                ) : (
                  <>
                    <QrCode size={16} aria-hidden="true" />
                    Lanjut ke Pembayaran QRIS
                  </>
                )}
              </button>

              <div className="checkout-bot-alt">
                <span>Lebih nyaman lewat Telegram?</span>
                <a
                  href={`${telegramBotUrl}?start=prod_${encodeURIComponent(selectedProduct.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Send size={13} aria-hidden="true" />
                  Buka @{botUsername}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
