"use client";

import { useState, useEffect } from "react";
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
          <h1 className="text-2xl font-bold text-zinc-100 tracking-tight">
            Katalog Produk
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Kelola produk yang dapat dilihat dan dibeli oleh pengguna bot Telegram
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition flex items-center gap-2 self-start shadow-sm active:scale-95"
        >
          <span>+</span> Tambah Produk Baru
        </button>
      </div>

      {/* Filter & Search Bar (Stitch Style) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-[#121215] border border-[#27272a]">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "ALL"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Semua ({products.length})
          </button>
          <button
            onClick={() => setStatusFilter("ACTIVE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "ACTIVE"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Aktif ({products.filter((p) => p.active).length})
          </button>
          <button
            onClick={() => setStatusFilter("INACTIVE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === "INACTIVE"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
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
            className="w-full px-3 py-1.5 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-zinc-500">Memuat data produk...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-[#121215] border border-[#27272a] space-y-3">
          <div className="text-3xl">🛍</div>
          <div className="text-sm font-semibold text-zinc-200">Tidak Ada Produk Ditemukan</div>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto">
            {searchQuery
              ? "Coba ubah kata kunci pencarian Anda."
              : "Klik tombol 'Tambah Produk Baru' untuk menambahkan produk pertama Anda."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#27272a] bg-[#121215] shadow-sm">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-[#0e0e11] text-[11px] uppercase tracking-wider text-zinc-400 font-semibold border-b border-[#27272a]">
              <tr>
                <th className="px-5 py-3.5">Nama Produk</th>
                <th className="px-5 py-3.5">Tipe</th>
                <th className="px-5 py-3.5">Harga</th>
                <th className="px-5 py-3.5">Stok Tersedia</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222226]">
              {filteredProducts.map((prod) => {
                const stockCount = prod.stats?.available || 0;
                let stockBadge = (
                  <span className="text-zinc-500">Auto / Unlimited</span>
                );

                if (prod.type === "LICENSE_KEY") {
                  if (stockCount > 5) {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {stockCount} unit
                      </span>
                    );
                  } else if (stockCount > 0) {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        {stockCount} unit (Menipis)
                      </span>
                    );
                  } else {
                    stockBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        0 unit (Habis)
                      </span>
                    );
                  }
                }

                return (
                  <tr key={prod.id} className="hover:bg-[#18181b]/50 transition">
                    <td className="px-5 py-4 font-medium text-zinc-100">
                      <div className="font-semibold text-xs">{prod.name}</div>
                      <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                        /{prod.slug}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="px-2 py-1 rounded text-[10px] font-mono font-semibold bg-[#1a1a1e] text-zinc-300 border border-[#2e2e33]">
                        {prod.type}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-bold text-zinc-100">
                      Rp{prod.price.toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4">{stockBadge}</td>
                    <td className="px-5 py-4">
                      <button
                        onClick={() => toggleStatus(prod)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition ${
                          prod.active
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20"
                            : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                        }`}
                      >
                        {prod.active ? "● Aktif" : "○ Nonaktif"}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right space-x-2">
                      <button
                        onClick={() => openEditModal(prod)}
                        className="px-3 py-1.5 rounded-lg bg-[#1a1a1e] hover:bg-zinc-700 text-[11px] font-medium text-zinc-200 border border-[#2e2e33] transition"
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

      {/* Create / Edit Modal (Stitch Style) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg p-6 rounded-2xl bg-[#121215] border border-[#27272a] shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#222226] pb-3">
              <h2 className="text-base font-bold text-zinc-100">
                {editingProduct ? "Edit Detail Produk" : "Tambah Produk Baru"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-zinc-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-zinc-300 mb-1.5">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Netflix Premium 1 Bulan"
                  className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1.5">
                  Deskripsi / Panduan Produk
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Instruksi dan deskripsi singkat produk..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-300 mb-1.5">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    placeholder="35000"
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-medium text-zinc-300 mb-1.5">
                    Tipe Fulfillment
                  </label>
                  <select
                    value={type}
                    disabled={!!editingProduct}
                    onChange={(e) => setType(e.target.value as ProductType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 focus:outline-none focus:border-zinc-400 text-xs"
                  >
                    <option value="LICENSE_KEY">LICENSE_KEY (Akun / Kode Unik)</option>
                    <option value="TEXT">TEXT (Teks / Link Statis)</option>
                    <option value="TELEGRAM_FILE">TELEGRAM_FILE (Dokumen / File)</option>
                  </select>
                </div>
              </div>

              {type === "TEXT" && (
                <div>
                  <label className="block font-medium text-zinc-300 mb-1.5">
                    Payload Teks / Link Panduan
                  </label>
                  <textarea
                    rows={3}
                    value={textPayload}
                    onChange={(e) => setTextPayload(e.target.value)}
                    placeholder="Link Google Drive, instruksi, atau kode akses..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 text-xs font-mono"
                  />
                </div>
              )}

              {type === "TELEGRAM_FILE" && (
                <div>
                  <label className="block font-medium text-zinc-300 mb-1.5">
                    Telegram File ID
                  </label>
                  <input
                    type="text"
                    value={telegramFileId}
                    onChange={(e) => setTelegramFileId(e.target.value)}
                    placeholder="Contoh: BQACAgUAAxkBAAI..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 text-xs font-mono"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="activeCheck"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded bg-[#0a0a0c] border-zinc-700 text-white focus:ring-0 w-4 h-4"
                />
                <label htmlFor="activeCheck" className="text-xs text-zinc-300 font-medium cursor-pointer">
                  Produk langsung aktif untuk dijual di bot Telegram
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#222226]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#1a1a1e] hover:bg-zinc-800 text-zinc-300 font-medium text-xs transition border border-[#27272a]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs transition disabled:opacity-50 shadow-sm"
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
