"use client";

import { useState, useEffect } from "react";
import type { BroadcastRecord } from "@/lib/services/broadcastService";
import type { ProductWithStats } from "@/lib/services/productService";

export default function AdminBroadcastPage() {
  const [totalUsers, setTotalUsers] = useState<number>(0);
  const [history, setHistory] = useState<BroadcastRecord[]>([]);
  const [products, setProducts] = useState<ProductWithStats[]>([]);
  const [botUsername, setBotUsername] = useState<string>("j0eeys_bot");
  const [loading, setLoading] = useState(true);

  // Form State
  const [targetType, setTargetType] = useState<"ALL" | "SPECIFIC">("ALL");
  const [targetUserId, setTargetUserId] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [buttonText, setButtonText] = useState("");
  const [buttonUrl, setButtonUrl] = useState("");
  const [linkedProductId, setLinkedProductId] = useState("");

  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetchBroadcastData();
  }, []);

  async function fetchBroadcastData() {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/broadcast");
      if (res.ok) {
        const data = await res.json();
        setTotalUsers(data.totalUsers || 0);
        setHistory(data.history || []);
        setProducts(data.products || []);
        if (data.botUsername) setBotUsername(data.botUsername);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function handleProductLinkSelect(productId: string) {
    setLinkedProductId(productId);
    if (!productId) return;

    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setButtonText(`🛍 Beli ${prod.name} Sekarang`);
      setButtonUrl(`https://t.me/${botUsername}?start=prod_${prod.id}`);
      if (!title) {
        setTitle(`📢 RESTOK: ${prod.name} Tersedia Lagi!`);
      }
      if (!message) {
        setMessage(
          `Halo! Stok produk ${prod.name} (Rp${prod.price.toLocaleString("id-ID")}) sudah tersedia kembali. Klik tombol di bawah untuk langsung membeli secara instan!`
        );
      }
    }
  }

  async function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setFeedback({ type: "error", text: "Judul dan isi pesan notifikasi wajib diisi." });
      return;
    }

    const recipientDesc =
      targetType === "ALL"
        ? `seluruh ${totalUsers} pengguna terdaftar`
        : `pengguna Telegram ID ${targetUserId}`;

    if (!confirm(`Yakin ingin mengirim notifikasi ini ke ${recipientDesc}?`)) {
      return;
    }

    setSending(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetUserId: targetType === "SPECIFIC" ? targetUserId : undefined,
          title,
          message,
          buttonText: buttonText.trim() || undefined,
          buttonUrl: buttonUrl.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setFeedback({
          type: "success",
          text: `✅ ${data.message || "Notifikasi berhasil dikirim!"}`,
        });
        setTitle("");
        setMessage("");
        setButtonText("");
        setButtonUrl("");
        setTargetUserId("");
        setLinkedProductId("");
        fetchBroadcastData();
      } else {
        setFeedback({
          type: "error",
          text: `❌ Gagal: ${data.error || "Gagal mengirim notifikasi"}`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "❌ Terjadi kesalahan jaringan saat mengirim notifikasi." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#392c35]">
            Kirim Notifikasi &amp; Broadcast Bot
          </h1>
          <p className="text-xs text-[#806b76] mt-0.5">
            Kirim pesan broadcast dengan tautan langsung ke produk tertentu (*Deep Link Telegram*)
          </p>
        </div>

        {/* Registered Users Badge */}
        <div className="p-3 rounded-xl bg-white border border-[#efdde2] flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#fff0f3] text-[#b83d64] flex items-center justify-center text-sm font-bold">
            👥
          </div>
          <div>
            <div className="text-[10px] text-[#806b76] font-medium uppercase tracking-wider">
              Total Pengguna Bot
            </div>
            <div className="text-sm font-bold text-[#392c35] font-mono">
              {totalUsers} User Terdaftar
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium border flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-[#806b76] hover:text-[#392c35]">✕</button>
        </div>
      )}

      {/* Grid: Form & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form (7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white border border-[#efdde2] space-y-6">
          <h2 className="text-sm font-bold text-[#392c35]">
            📝 Buat Pesan Notifikasi Baru
          </h2>

          <form onSubmit={handleSendBroadcast} className="space-y-4">
            {/* Target Audience */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#66515e]">Target Penerima:</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTargetType("ALL")}
                  className={`p-3 rounded-xl text-left border transition text-xs ${
                    targetType === "ALL"
                      ? "bg-[#fff0f3] border-[#b83d64] text-[#392c35] font-semibold"
                      : "bg-[#fffaf7] border-[#efdde2] text-[#806b76] hover:border-[#efdde2]"
                  }`}
                >
                  <div className="font-bold">📢 Semua Pengguna</div>
                  <div className="text-[11px] text-[#806b76] mt-0.5">Broadcast ke {totalUsers} user</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetType("SPECIFIC")}
                  className={`p-3 rounded-xl text-left border transition text-xs ${
                    targetType === "SPECIFIC"
                      ? "bg-[#fff0f3] border-[#b83d64] text-[#392c35] font-semibold"
                      : "bg-[#fffaf7] border-[#efdde2] text-[#806b76] hover:border-[#efdde2]"
                  }`}
                >
                  <div className="font-bold">🎯 User Tertentu</div>
                  <div className="text-[11px] text-[#806b76] mt-0.5">Kirim ke 1 Telegram User ID</div>
                </button>
              </div>
            </div>

            {/* Target User ID if Specific */}
            {targetType === "SPECIFIC" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#66515e]">
                  Telegram User ID Tujuan:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 1293989433"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] font-mono"
                />
              </div>
            )}

            {/* Quick Product Link Selector */}
            <div className="p-3.5 rounded-xl bg-[#fff0f3] border border-[#efdde2] space-y-2">
              <label className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                <span>⚡ Opsi Cepat: Tautkan Langsung ke Produk</span>
              </label>
              <select
                value={linkedProductId}
                onChange={(e) => handleProductLinkSelect(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] focus:outline-none focus:border-[#b83d64]"
              >
                <option value="">-- Pilih Produk untuk Auto-Generate Link Otomatis --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Rp{p.price.toLocaleString("id-ID")})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#806b76]">
                Memilih produk akan otomatis mengisi format tombol deep-link Telegram, sehingga pembeli yang mengklik tombol akan langsung masuk ke menu pembelian produk tersebut!
              </p>
            </div>

            {/* Judul Notifikasi */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#66515e]">Judul / Headline:</label>
              <input
                type="text"
                required
                placeholder="Contoh: 📢 RESTOK: Akun Gmail Fresh Tersedia Lagi!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] font-medium"
              />
            </div>

            {/* Isi Pesan */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#66515e]">Isi Pesan Notifikasi:</label>
              <textarea
                rows={5}
                required
                placeholder="Halo! Stok baru akun Gmail Fresh bergaransi sudah masuk sebanyak 50 unit. Beli sekarang sebelum kehabisan!"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] leading-relaxed"
              />
            </div>

            {/* Optional Call to Action Button */}
            <div className="p-4 rounded-xl bg-[#fffaf7] border border-[#efdde2] space-y-3">
              <div className="text-xs font-semibold text-[#66515e]">
                🔗 Tombol Tautan Call-To-Action (Opsional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#806b76] block mb-1">Teks Tombol:</label>
                  <input
                    type="text"
                    placeholder="Contoh: 🛍 Buka Katalog"
                    value={buttonText}
                    onChange={(e) => setButtonText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#806b76] block mb-1">Link URL Telegram:</label>
                  <input
                    type="url"
                    placeholder={`https://t.me/${botUsername}?start=prod_gmail-fresh`}
                    value={buttonUrl}
                    onChange={(e) => setButtonUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] font-mono text-[11px]"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={sending || !title.trim() || !message.trim()}
                className="w-full py-3 px-5 rounded-xl bg-[#b83d64] hover:bg-[#9c3054] text-white font-bold text-xs transition shadow-md active:scale-95 disabled:opacity-40 flex items-center justify-center gap-2"
              >
                <span>{sending ? "⏳ Sedang Mengirim Broadcast..." : "🚀 Kirim Notifikasi Sekarang"}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Live Telegram Message Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-2xl bg-white border border-[#efdde2] space-y-4">
            <div className="flex items-center justify-between border-b border-[#efdde2] pb-3">
              <div className="text-xs font-bold text-[#66515e]">📱 Pratinjau Tampilan di Telegram</div>
              <span className="text-[10px] text-[#806b76] font-mono">Live Preview</span>
            </div>

            {/* Telegram Chat Bubble Mockup */}
            <div className="p-4 rounded-2xl bg-[#fff5f7] border border-[#efdde2] space-y-3 shadow-lg">
              <div className="flex items-center gap-2 text-[11px] text-[#b83d64] font-semibold border-b border-[#efdde2] pb-2">
                <span>🤖 @{botUsername}</span>
                <span className="text-[10px] text-[#806b76] ml-auto">Baru Saja</span>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-sm text-[#392c35]">
                  {title ? `📢 ${title}` : "📢 Judul Notifikasi Anda"}
                </div>
                <div className="text-xs text-[#66515e] whitespace-pre-wrap leading-relaxed">
                  {message || "Isi pesan yang Anda tulis akan muncul di sini persis seperti yang akan diterima oleh pembeli di aplikasi Telegram mereka."}
                </div>
                <div className="text-[10px] text-[#806b76] italic pt-1">
                  Pesan resmi dari Administrator Toko.
                </div>
              </div>

              {buttonText && (
                <div className="pt-2">
                  <div className="w-full py-2.5 px-3 rounded-xl bg-[#f8e3ea] hover:bg-[#efd4de] text-center text-xs font-semibold text-[#b83d64] border border-[#e5becd] shadow-sm">
                    {buttonText} ↗
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-[#fffaf7] border border-[#efdde2] text-[11px] text-[#806b76] leading-relaxed space-y-1">
              <div className="text-[#53414d] font-semibold">✨ Cara Kerja Link Produk:</div>
              <div>
                Format URL: <code>https://t.me/{botUsername}?start=prod_ID_PRODUK</code>
              </div>
              <div>
                Saat pembeli mengklik tombol tersebut, Telegram otomatis membuka bot dan langsung memunculkan produk tersebut lengkap dengan opsi ketik jumlah pembelian!
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#392c35]">
            📜 Riwayat Broadcast Notifikasi ({history.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#806b76]">Memuat riwayat...</div>
        ) : history.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-white border border-[#efdde2] text-xs text-[#806b76]">
            Belum ada riwayat broadcast yang dikirim.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#efdde2] bg-white shadow-sm">
            <table className="w-full text-left text-xs text-[#66515e]">
              <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#806b76] font-semibold border-b border-[#efdde2]">
                <tr>
                  <th className="px-5 py-3.5">Judul &amp; Pesan</th>
                  <th className="px-5 py-3.5">Target</th>
                  <th className="px-5 py-3.5">Penerima</th>
                  <th className="px-5 py-3.5">Pengirim</th>
                  <th className="px-5 py-3.5">Waktu Kirim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efdde2] font-sans text-xs">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-[#fff0f3]/60 transition">
                    <td className="px-5 py-4 font-medium text-[#53414d] max-w-sm">
                      <div className="font-bold text-[#392c35]">{h.title}</div>
                      <div className="text-[11px] text-[#806b76] line-clamp-1 mt-0.5 font-sans">
                        {h.message}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-mono">
                      {h.targetType === "ALL" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#b83d64] border border-[#efdde2]">
                          ALL USERS
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#fff0f3] text-[#b83d64] border border-[#efdde2]">
                          USER: {h.targetUserId}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs">
                      <span className="text-emerald-700 font-bold">{h.sentCount} Berhasil</span>
                      {h.failedCount > 0 && (
                        <span className="text-rose-700 ml-2">({h.failedCount} Gagal)</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-[#806b76] text-[11px] font-mono">
                      {h.adminEmail}
                    </td>
                    <td className="px-5 py-4 text-[#806b76] text-[11px]">
                      {new Date(h.createdAt).toLocaleString("id-ID")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
