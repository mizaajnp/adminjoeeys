"use client";

import { useState, useEffect, useCallback } from "react";
import type { ProductWithStats } from "@/lib/services/productService";
import type { MaskedInventoryItem, ImportPreviewResult } from "@/lib/services/inventoryService";
import type { InventoryStatus } from "@/types/database";

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<ProductWithStats[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"list" | "paste" | "upload">("list");

  // Stock List state
  const [items, setItems] = useState<MaskedInventoryItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [revealedPayloads, setRevealedPayloads] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [selectedStockIds, setSelectedStockIds] = useState<string[]>([]);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Bulk Paste / Import state
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchItems = useCallback(async () => {
    if (!selectedProductId) return;
    try {
      const url =
        statusFilter === "ALL"
          ? `/api/admin/inventory?productId=${selectedProductId}`
          : `/api/admin/inventory?productId=${selectedProductId}&status=${statusFilter}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setSelectedStockIds([]);
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedProductId, statusFilter]);

  useEffect(() => {
    if (selectedProductId) {
      fetchItems();
    }
  }, [selectedProductId, statusFilter, fetchItems]);

  async function fetchProducts() {
    try {
      const res = await fetch("/api/admin/products");
      if (res.ok) {
        const data = await res.json();
        const licenseProducts = (data.products || []).filter(
          (p: ProductWithStats) => p.type === "LICENSE_KEY"
        );
        setProducts(licenseProducts);
        if (licenseProducts.length > 0) {
          const requestedId = new URLSearchParams(window.location.search).get("productId");
          const matched = requestedId
            ? licenseProducts.find((p: ProductWithStats) => p.id === requestedId)
            : null;
          setSelectedProductId((current) => current || matched?.id || licenseProducts[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleReveal(stockId: string) {
    if (revealedPayloads[stockId]) {
      const updated = { ...revealedPayloads };
      delete updated[stockId];
      setRevealedPayloads(updated);
      return;
    }

    setRevealingId(stockId);
    try {
      const res = await fetch(`/api/admin/inventory/${stockId}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProductId }),
      });
      if (res.ok) {
        const data = await res.json();
        setRevealedPayloads((prev) => ({
          ...prev,
          [stockId]: data.payload,
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setRevealingId(null);
    }
  }

  async function handleToggleStatus(stockId: string, currentStatus: InventoryStatus) {
    const targetStatus = currentStatus === "AVAILABLE" ? "DISABLED" : "AVAILABLE";
    try {
      const res = await fetch(`/api/admin/inventory/${stockId}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProductId, targetStatus }),
      });
      if (res.ok) {
        await fetchItems();
        await fetchProducts();
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function handleDeleteStock(stockId: string) {
    if (!confirm("Yakin ingin menghapus item stok ini? Data yang dihapus tidak dapat dikembalikan.")) {
      return;
    }

    setActionMessage(null);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProductId, stockId }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage("✅ Item stok berhasil dihapus.");
        await fetchItems();
        await fetchProducts();
      } else {
        setActionMessage(`❌ Gagal: ${data.error || "Gagal menghapus stok"}`);
      }
    } catch {
      setActionMessage("❌ Terjadi kesalahan jaringan.");
    }
  }

  async function handleBulkDelete() {
    if (selectedStockIds.length === 0) return;
    if (
      !confirm(
        `Yakin ingin menghapus ${selectedStockIds.length} item stok yang dipilih? Data yang dihapus tidak dapat dikembalikan.`
      )
    ) {
      return;
    }

    setActionMessage(null);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          stockIds: selectedStockIds,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(`✅ ${data.message || `Berhasil menghapus ${data.deletedCount} item stok.`}`);
        setSelectedStockIds([]);
        await fetchItems();
        await fetchProducts();
      } else {
        setActionMessage(`❌ Gagal: ${data.error || "Gagal menghapus stok terpilih"}`);
      }
    } catch {
      setActionMessage("❌ Terjadi kesalahan jaringan.");
    }
  }

  function handleSelectAll(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.checked) {
      const deletableIds = filteredItems
        .filter((i) => i.status === "AVAILABLE" || i.status === "DISABLED")
        .map((i) => i.id);
      setSelectedStockIds(deletableIds);
    } else {
      setSelectedStockIds([]);
    }
  }

  function handleSelectRow(stockId: string) {
    if (selectedStockIds.includes(stockId)) {
      setSelectedStockIds(selectedStockIds.filter((id) => id !== stockId));
    } else {
      setSelectedStockIds([...selectedStockIds, stockId]);
    }
  }

  async function handleCheckPreview() {
    if (!rawText.trim() || !selectedProductId) return;
    setImportMessage(null);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          rawText,
          previewOnly: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPreview(data.preview);
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function handleCommitImport() {
    if (!rawText.trim() || !selectedProductId) return;
    setImporting(true);
    setImportMessage(null);

    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          rawText,
          previewOnly: false,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setImportMessage(
          `✅ Berhasil mengimpor ${data.result.insertedCount} unit stok baru! (${data.result.duplicateCount} duplikat diabaikan)`
        );
        setRawText("");
        setPreview(null);
        await fetchItems();
        await fetchProducts();
      } else {
        const errData = await res.json();
        setImportMessage(`❌ Error: ${errData.error || "Gagal mengimpor stok"}`);
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setImportMessage(`❌ Error: ${err.message}`);
      }
    } finally {
      setImporting(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setRawText(content);
        setActiveTab("paste");
      }
    };
    reader.readAsText(file);
  }

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  // Filtered items
  const filteredItems = items.filter((item) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.maskedPayload.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.orderId && item.orderId.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header & Product Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#392c35] tracking-tight">
            Manajemen Stok &amp; Inventory
          </h1>
          <p className="text-xs text-[#806b76] mt-1">
            Kelola stok akun / lisensi digital, hapus stok, dan deteksi duplikasi hash SHA-256
          </p>
        </div>

        {/* Product Selector */}
        {products.length > 0 && (
          <div className="flex min-w-0 w-full sm:w-64 shrink-0 items-center gap-2">
            <label htmlFor="inventory-product" className="text-xs text-[#806b76] font-medium">Produk:</label>
            <select
              id="inventory-product"
              value={selectedProductId}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setPreview(null);
                setImportMessage(null);
                setActionMessage(null);
              }}
              className="min-w-0 flex-1 px-3.5 py-2 rounded-lg bg-white border border-[#efdde2] text-[#392c35] text-xs font-semibold focus:outline-none focus:border-[#b83d64]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Tersedia: {p.stats?.available || 0})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {actionMessage && (
        <div className="p-3 rounded-xl bg-white border border-[#efdde2] text-[#53414d] text-xs flex items-center justify-between">
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage(null)} className="text-[#806b76] hover:text-[#392c35]">✕</button>
        </div>
      )}

      {loading ? (
        <div className="p-16 text-center text-xs text-[#806b76]">Memuat stok...</div>
      ) : products.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white border border-[#efdde2] space-y-3">
          <div className="text-3xl">📦</div>
          <div className="text-sm font-semibold text-[#53414d]">
            Belum Ada Produk Bertipe LICENSE_KEY
          </div>
          <p className="text-xs text-[#806b76] max-w-md mx-auto">
            Halaman inventory digunakan khusus untuk produk bertipe LICENSE_KEY (akun/lisensi unik).
            Silakan tambahkan produk tipe LICENSE_KEY pada menu Katalog Produk terlebih dahulu.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Navigation Tabs  */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-white border border-[#efdde2] w-full sm:w-fit max-w-full">
            <button
              onClick={() => setActiveTab("list")}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition ${
                activeTab === "list"
                  ? "bg-[#b83d64] text-white font-semibold shadow-sm"
                  : "text-[#806b76] hover:text-[#53414d]"
              }`}
            >
              Daftar Stok ({items.length})
            </button>
            <button
              onClick={() => setActiveTab("paste")}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition ${
                activeTab === "paste"
                  ? "bg-[#b83d64] text-white font-semibold shadow-sm"
                  : "text-[#806b76] hover:text-[#53414d]"
              }`}
            >
              + Bulk Paste Stok
            </button>
            <button
              onClick={() => setActiveTab("upload")}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition ${
                activeTab === "upload"
                  ? "bg-[#b83d64] text-white font-semibold shadow-sm"
                  : "text-[#806b76] hover:text-[#53414d]"
              }`}
            >
              📁 Upload File (.txt / .csv)
            </button>
          </div>

          {/* TAB 1: LIST STOK */}
          {activeTab === "list" && (
            <div className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#efdde2]">
                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#806b76]">Status:</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] focus:outline-none focus:border-[#b83d64]"
                    >
                      <option value="ALL">Semua Status ({items.length})</option>
                      <option value="AVAILABLE">AVAILABLE (Tersedia)</option>
                      <option value="RESERVED">RESERVED (Menunggu Bayar)</option>
                      <option value="SOLD">SOLD (Terjual)</option>
                      <option value="DISABLED">DISABLED (Dinonaktifkan)</option>
                    </select>
                  </div>

                  {selectedStockIds.length > 0 && (
                    <button
                      onClick={handleBulkDelete}
                      className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
                    >
                      <span>🗑 Hapus Terpilih ({selectedStockIds.length})</span>
                    </button>
                  )}
                </div>

                <div className="w-full sm:w-64">
                  <input
                    type="text"
                    placeholder="Cari payload / order ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64]"
                  />
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="p-12 text-center rounded-xl bg-white border border-[#efdde2] text-[#806b76] text-xs">
                  Tidak ada data stok untuk filter ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#efdde2] bg-white shadow-sm">
                  <table className="w-full text-left text-xs text-[#66515e]">
                    <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#806b76] font-semibold border-b border-[#efdde2]">
                      <tr>
                        <th className="px-4 py-3.5 w-10">
                          <input
                            type="checkbox"
                            onChange={handleSelectAll}
                            checked={
                              selectedStockIds.length > 0 &&
                              selectedStockIds.length ===
                                filteredItems.filter(
                                  (i) =>
                                    i.status === "AVAILABLE" ||
                                    i.status === "DISABLED"
                                ).length
                            }
                            className="rounded border-[#efdde2] bg-[#fffaf7] text-[#b83d64]"
                          />
                        </th>
                        <th className="px-5 py-3.5">Isi Akun / Payload Lisensi</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5">Order ID Terkait</th>
                        <th className="px-5 py-3.5">Waktu Input</th>
                        <th className="px-5 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efdde2] font-mono text-xs">
                      {filteredItems.map((item) => {
                        const isRevealed = !!revealedPayloads[item.id];
                        const displayPayload = isRevealed
                          ? revealedPayloads[item.id]
                          : item.maskedPayload;
                        const isDeletable =
                          item.status === "AVAILABLE" || item.status === "DISABLED";
                        const isChecked = selectedStockIds.includes(item.id);

                        let statusBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#806b76] border border-[#efdde2]">
                            {item.status}
                          </span>
                        );

                        if (item.status === "AVAILABLE") {
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              AVAILABLE
                            </span>
                          );
                        } else if (item.status === "RESERVED") {
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              RESERVED
                            </span>
                          );
                        } else if (item.status === "SOLD") {
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#b83d64] border border-[#efdde2]">
                              SOLD
                            </span>
                          );
                        }

                        return (
                          <tr key={item.id} className="hover:bg-[#fff0f3]/60 transition">
                            <td className="px-4 py-4">
                              {isDeletable && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleSelectRow(item.id)}
                                  className="rounded border-[#efdde2] bg-[#fffaf7] text-[#b83d64]"
                                />
                              )}
                            </td>
                            <td className="px-5 py-4 font-medium text-[#53414d]">
                              <div className="flex items-center gap-3">
                                <span className={isRevealed ? "text-amber-800 select-all font-semibold" : ""}>
                                  {displayPayload}
                                </span>
                                <button
                                  onClick={() => handleReveal(item.id)}
                                  disabled={revealingId === item.id}
                                  className="px-2 py-0.5 rounded bg-[#fff0f3] hover:bg-[#f1dbe2] text-[10px] text-[#66515e] font-sans border border-[#efdde2] transition"
                                >
                                  {revealingId === item.id
                                    ? "..."
                                    : isRevealed
                                    ? "Sembunyikan"
                                    : "Buka Asli"}
                                </button>
                              </div>
                            </td>
                            <td className="px-5 py-4 font-sans">{statusBadge}</td>
                            <td className="px-5 py-4 font-mono text-[#806b76]">
                              {item.orderId ? `#${item.orderId}` : "-"}
                            </td>
                            <td className="px-5 py-4 font-sans text-[#806b76] text-[11px]">
                              {new Date(item.createdAt).toLocaleString("id-ID")}
                            </td>
                            <td className="px-5 py-4 text-right font-sans space-x-2">
                              {isDeletable && (
                                <>
                                  <button
                                    onClick={() => handleToggleStatus(item.id, item.status)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                                      item.status === "AVAILABLE"
                                        ? "bg-[#fff0f3] hover:bg-[#fff0f3] text-[#66515e] border-[#efdde2]"
                                        : "bg-emerald-700 hover:bg-emerald-800 text-white border-transparent"
                                    }`}
                                  >
                                    {item.status === "AVAILABLE" ? "Nonaktifkan" : "Aktifkan"}
                                  </button>

                                  <button
                                    onClick={() => handleDeleteStock(item.id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-medium border border-rose-200 transition"
                                    title="Hapus Stok"
                                  >
                                    🗑 Hapus
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BULK PASTE  */}
          {activeTab === "paste" && (
            <div className="p-6 rounded-2xl bg-white border border-[#efdde2] space-y-6">
              <div>
                <h3 className="text-base font-bold text-[#392c35]">
                  Bulk Paste Stok untuk {selectedProduct?.name}
                </h3>
                <p className="text-xs text-[#806b76] mt-1">
                  Tempelkan daftar akun/lisensi di bawah ini (1 baris = 1 stok akun/kunci lisensi).
                  Sistem otomatis mendeteksi dan mengabaikan duplikasi menggunakan enkripsi hash SHA-256.
                </p>
              </div>

              {importMessage && (
                <div className="p-3.5 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-xs font-medium">
                  {importMessage}
                </div>
              )}

              <div>
                <textarea
                  rows={8}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="user1@gmail.com|pass1&#10;user2@gmail.com|pass2&#10;user3@gmail.com|pass3"
                  className="w-full p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-[#53414d] font-mono text-xs placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCheckPreview}
                  disabled={!rawText.trim()}
                  className="px-4 py-2 rounded-xl bg-[#fff0f3] hover:bg-[#fff0f3] text-[#53414d] font-semibold text-xs border border-[#efdde2] transition disabled:opacity-40"
                >
                  🔍 Cek Pratinjau &amp; Deteksi Duplikat
                </button>

                <button
                  type="button"
                  onClick={handleCommitImport}
                  disabled={importing || !rawText.trim()}
                  className="px-5 py-2 rounded-xl bg-[#b83d64] hover:bg-[#9c3054] text-white font-bold text-xs transition shadow-sm disabled:opacity-40 active:scale-95 flex items-center gap-2"
                >
                  <span>{importing ? "⏳ Menyimpan..." : "💾 Masukkan ke Database"}</span>
                </button>
              </div>

              {/* Preview Cards */}
              {preview && (
                <div className="p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] space-y-4">
                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-[#806b76]">Total Baris: <b>{preview.totalParsed}</b></span>
                    <span className="text-emerald-700">Siap Masuk: <b>{preview.validPayloads.length}</b></span>
                    <span className="text-amber-800">Duplikat (Ditolak): <b>{preview.duplicatePayloads.length}</b></span>
                  </div>

                  {preview.duplicatePayloads.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-amber-800 font-semibold">Duplikat Terdeteksi:</div>
                      <div className="p-3 rounded-lg bg-white border border-amber-200 text-amber-800 font-mono text-[11px] space-y-1 max-h-32 overflow-y-auto">
                        {preview.duplicatePayloads.map((d, i) => (
                          <div key={i} className="line-through">{d}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: UPLOAD FILE */}
          {activeTab === "upload" && (
            <div className="p-8 rounded-2xl bg-white border border-[#efdde2] text-center space-y-4 max-w-xl mx-auto">
              <div className="text-4xl">📁</div>
              <div>
                <h3 className="text-base font-bold text-[#392c35]">
                  Upload File Daftar Stok (.txt / .csv)
                </h3>
                <p className="text-xs text-[#806b76] mt-1">
                  Pilih file teks berisi data akun atau lisensi (1 baris per item).
                </p>
              </div>

              <div className="pt-2">
                <label className="px-5 py-2.5 rounded-xl bg-[#b83d64] hover:bg-[#9c3054] text-white font-bold text-xs cursor-pointer inline-block transition shadow-sm">
                  Pilih File
                  <input
                    type="file"
                    accept=".txt,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
