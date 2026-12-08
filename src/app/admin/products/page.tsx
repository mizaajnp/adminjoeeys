"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { ProductWithStats } from "@/lib/services/productService";
import type { ProductType } from "@/types/database";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithStats | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Form states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState<number>(10000);
  const [type, setType] = useState<ProductType>("LICENSE_KEY");
  const [active, setActive] = useState(true);
  const [textPayload, setTextPayload] = useState("");
  const [canvaInviteUrl, setCanvaInviteUrl] = useState("");
  const [telegramFileId, setTelegramFileId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  async function fetchProducts() {
    try {
      const res = await fetch("/api/admin/products");
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setEditingProduct(null);
    setName("");
    setDescription("");
    setPrice(10000);
    setType("LICENSE_KEY");
    setActive(true);
    setTextPayload("");
    setCanvaInviteUrl("");
    setTelegramFileId("");
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(prod: ProductWithStats) {
    setEditingProduct(prod);
    setName(prod.name);
    setDescription(prod.description || "");
    setPrice(prod.price);
    setType(prod.type);
    setActive(prod.active);
    setTextPayload(prod.textPayload || "");
    setCanvaInviteUrl(prod.canvaInviteUrl || "");
    setTelegramFileId(prod.telegramFileId || "");
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      const payload = {
        name,
        description,
        price: Number(price),
        type,
        active,
        textPayload: type === "TEXT" ? textPayload : null,
        canvaInviteUrl: type !== "TELEGRAM_FILE" ? canvaInviteUrl.trim() || null : null,
        telegramFileId: type === "TELEGRAM_FILE" ? telegramFileId : null,
      };

      let res: Response;
      if (editingProduct) {
        res = await fetch(`/api/admin/products/${editingProduct.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch("/api/admin/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Gagal menyimpan produk");
      }

      setModalOpen(false);
      await fetchProducts();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError("Gagal menyimpan data");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(prod: ProductWithStats) {
    try {
      const res = await fetch(`/api/admin/products/${prod.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !prod.active }),
      });
      if (res.ok) {
        await fetchProducts();
      }
    } catch (err) {
      console.error(err);
    }
  }

  // Filtered Products
  const filteredProducts = products.filter((p) => {
    if (statusFilter === "ACTIVE" && !p.active) return false;
    if (statusFilter === "INACTIVE" && p.active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#392c35] tracking-tight">
            Katalog Produk
          </h1>
          <p className="text-xs text-[#806b76] mt-1">
            Kelola produk yang dapat dilihat dan dibeli oleh pengguna bot Telegram
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-lg bg-[#b83d64] hover:bg-[#9c3054] text-white font-semibold text-xs transition flex items-center gap-2 self-start shadow-sm active:scale-95"
        >
          <span>+</span> Tambah Produk Baru
        </button>
      </div>

      {/* Filter & Search Bar  */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#efdde2]">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "ALL"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Semua ({products.length})
          </button>
          <button
            onClick={() => setStatusFilter("ACTIVE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "ACTIVE"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Aktif ({products.filter((p) => p.active).length})
          </button>
          <button
            onClick={() => setStatusFilter("INACTIVE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "INACTIVE"
                ? "bg-[#b83d64] text-white font-semibold"
                : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
            }`}
          >
            Nonaktif ({products.filter((p) => !p.active).length})
          </button>
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari nama produk / slug..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64]"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-[#806b76]">Memuat data produk...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white border border-[#efdde2] space-y-3">
          <div className="text-3xl">🛍</div>
          <div className="text-sm font-semibold text-[#53414d]">Tidak Ada Produk Ditemukan</div>
          <p className="text-xs text-[#806b76] max-w-sm mx-auto">
            {searchQuery
              ? "Coba ubah kata kunci pencarian Anda."
              : "Klik tombol 'Tambah Produk Baru' untuk menambahkan produk pertama Anda."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#efdde2] bg-white shadow-sm">
          <table className="w-full text-left text-xs text-[#66515e]">
            <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#806b76] font-semibold border-b border-[#efdde2]">
              <tr>
                <th className="px-5 py-3.5">Nama Produk</th>
                <th className="px-5 py-3.5">Tipe</th>
                <th className="px-5 py-3.5">Harga</th>
                <th className="px-5 py-3.5">Stok Tersedia</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efdde2]">
              {filteredProducts.map((prod) => {
                const stockCount = prod.stats?.available || 0;
                let stockBadge = (
                  <span className="text-[#806b76]">Auto / Unlimited</span>
                );

                if (prod.canvaInviteUrl) {
                  stockBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Auto-Claim Canva
                    </span>
                  );
                } else if (prod.type === "LICENSE_KEY") {
                  if (stockCount > 5) {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {stockCount} unit
                      </span>
                    );
                  } else if (stockCount > 0) {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {stockCount} unit (Menipis)
                      </span>
                    );
                  } else {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        0 unit (Habis)
                      </span>
                    );
                  }
                }

                return (
                  <tr key={prod.id} className="hover:bg-[#fff0f3]/60 transition">
                    <td className="px-5 py-4 font-medium text-[#392c35]">
                      <div className="font-semibold text-xs">{prod.name}</div>
                      <div className="text-[11px] text-[#806b76] font-mono mt-0.5">
                        /{prod.slug}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="px-2 py-1 rounded text-[10px] font-mono font-semibold bg-[#fff0f3] text-[#66515e] border border-[#efdde2]">
                        {prod.type}
                      </span>
                      {prod.canvaInviteUrl && (
                        <div className="mt-1">
                          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            AUTO-CLAIM CANVA
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 font-bold text-[#392c35]">
                      Rp{prod.price.toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4">{stockBadge}</td>
                    <td className="px-5 py-4">
                      <button
                        onClick={() => toggleStatus(prod)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition ${
                          prod.active
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            : "bg-[#fff0f3] text-[#806b76] hover:bg-[#f1dbe2]"
                        }`}
                      >
                        {prod.active ? "● Aktif" : "○ Nonaktif"}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                      {prod.type === "LICENSE_KEY" && !prod.canvaInviteUrl && (
                        <Link
                          href={`/admin/inventory?productId=${encodeURIComponent(prod.id)}`}
                          className="inline-block px-3 py-1.5 rounded-lg bg-white hover:bg-[#fff0f3] text-[11px] font-medium text-[#b83d64] border border-[#efdde2] transition"
                        >
                          Isi Stok &rarr;
                        </Link>
                      )}
                      <button
                        onClick={() => openEditModal(prod)}
                        className="px-3 py-1.5 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[11px] font-medium text-[#53414d] border border-[#efdde2] transition"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal  */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#392c35]/40 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="product-form-title" className="w-full max-w-lg p-6 rounded-2xl bg-white border border-[#efdde2] shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#efdde2] pb-3">
              <h2 id="product-form-title" className="text-base font-bold text-[#392c35]">
                {editingProduct ? "Edit Detail Produk" : "Tambah Produk Baru"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Tutup formulir produk"
                className="text-[#806b76] hover:text-[#392c35] text-sm"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-[#66515e] mb-1.5">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Netflix Premium 1 Bulan"
                  className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-[#66515e] mb-1.5">
                  Deskripsi / Panduan Produk
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Instruksi dan deskripsi singkat produk..."
                  className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#66515e] mb-1.5">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    placeholder="35000"
                    className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#66515e] mb-1.5">
                    Tipe Fulfillment
                  </label>
                  <select
                    value={type}
                    disabled={!!editingProduct}
                    onChange={(e) => setType(e.target.value as ProductType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] focus:outline-none focus:border-[#b83d64] text-xs"
                  >
                    <option value="LICENSE_KEY">LICENSE_KEY (Akun / Kode Unik)</option>
                    <option value="TEXT">TEXT (Teks / Link Statis)</option>
                    <option value="TELEGRAM_FILE">TELEGRAM_FILE (Dokumen / File)</option>
                  </select>
                </div>
              </div>

              {type === "TEXT" && (
                <div>
                  <label className="block font-medium text-[#66515e] mb-1.5">
                    Payload Teks / Link Panduan
                  </label>
                  <textarea
                    rows={3}
                    value={textPayload}
                    onChange={(e) => setTextPayload(e.target.value)}
                    placeholder="Link Google Drive, instruksi, atau kode akses..."
                    className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs font-mono"
                  />
                </div>
              )}

              {type !== "TELEGRAM_FILE" && (
                <div>
                  <label
                    htmlFor="canva-invite-url-input"
                    className="block font-medium text-[#66515e] mb-1.5"
                  >
                    Link Undangan Canva (Opsional — Auto-Claim 1x Pakai)
                  </label>
                  <input
                    id="canva-invite-url-input"
                    type="url"
                    value={canvaInviteUrl}
                    onChange={(e) => setCanvaInviteUrl(e.target.value)}
                    placeholder="https://www.canva.com/brand/join?token=...&referrer=team-invite"
                    className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs font-mono"
                  />
                  <p className="mt-1.5 text-[11px] text-[#806b76] leading-relaxed">
                    Isi jika produk ini Canva Invite agar pembeli wajib input email Canva &amp;
                    menerima link klaim unik 1x pakai. Perbarui link di sini kapan saja saat token
                    Canva tim diganti (link lama yang belum diklaim otomatis ikut link baru).
                  </p>
                </div>
              )}

              {type === "TELEGRAM_FILE" && (
                <div>
                  <label className="block font-medium text-[#66515e] mb-1.5">
                    Telegram File ID
                  </label>
                  <input
                    type="text"
                    value={telegramFileId}
                    onChange={(e) => setTelegramFileId(e.target.value)}
                    placeholder="Contoh: BQACAgUAAxkBAAI..."
                    className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] text-xs font-mono"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="activeCheck"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded bg-[#fffaf7] border-[#efdde2] text-[#b83d64] focus:ring-0 w-4 h-4"
                />
                <label htmlFor="activeCheck" className="text-xs text-[#66515e] font-medium cursor-pointer">
                  Produk langsung aktif untuk dijual di bot Telegram
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#efdde2]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#fff0f3] hover:bg-[#fff0f3] text-[#66515e] font-medium text-xs transition border border-[#efdde2]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#b83d64] hover:bg-[#9c3054] text-white font-semibold text-xs transition disabled:opacity-50 shadow-sm"
                >
                  {saving ? "Menyimpan..." : "Simpan Produk"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
