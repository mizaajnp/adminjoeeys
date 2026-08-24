"use client";

import { useState, useEffect } from "react";
import type { AuditLog } from "@/types/database";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    fetchLogs();
  }, []);

  async function fetchLogs() {
    try {
      const res = await fetch("/api/admin/audit-logs");
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Filtered logs
  const filteredLogs = logs.filter((log) => {
    if (filterAction !== "ALL" && !log.action.startsWith(filterAction)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        log.action.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        (log.details && JSON.stringify(log.details).toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 tracking-tight">
            Audit Log Sistem
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Riwayat seluruh aktivitas administratif, mutasi stok, transaksi, dan pengiriman produk
          </p>
        </div>
        <button
          onClick={fetchLogs}
          className="px-3.5 py-2 rounded-lg bg-[#1a1a1e] hover:bg-zinc-800 text-zinc-200 text-xs font-medium border border-[#27272a] transition self-start flex items-center gap-2"
        >
          <span>🔄</span> Refresh Log
        </button>
      </div>

      {/* Filter Bar (Stitch Style) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-[#121215] border border-[#27272a]">
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setFilterAction("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filterAction === "ALL"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Semua ({logs.length})
          </button>
          <button
            onClick={() => setFilterAction("PRODUCT")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filterAction === "PRODUCT"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Produk
          </button>
          <button
            onClick={() => setFilterAction("STOCK")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filterAction === "STOCK"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Stok
          </button>
          <button
            onClick={() => setFilterAction("PAYMENT")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filterAction === "PAYMENT"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Payment
          </button>
          <button
            onClick={() => setFilterAction("FULFILLMENT")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              filterAction === "FULFILLMENT"
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-[#18181b]"
            }`}
          >
            Fulfillment
          </button>
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari aksi / actor / target..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-[#0a0a0c] border border-[#27272a] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-zinc-500">Memuat audit log...</div>
      ) : filteredLogs.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-[#121215] border border-[#27272a] text-zinc-400 text-xs">
          Belum ada catatan aktivitas di log audit.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#27272a] bg-[#121215] shadow-sm">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-[#0e0e11] text-[11px] uppercase tracking-wider text-zinc-400 font-semibold border-b border-[#27272a]">
              <tr>
                <th className="px-5 py-3.5">Waktu</th>
                <th className="px-5 py-3.5">Aksi / Event</th>
                <th className="px-5 py-3.5">Pelaku (Actor)</th>
                <th className="px-5 py-3.5">Target Node</th>
                <th className="px-5 py-3.5">Detail Tambahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222226] font-mono text-xs">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#18181b]/50 transition">
                  <td className="px-5 py-4 font-sans text-zinc-400 whitespace-nowrap text-[11px]">
                    {new Date(log.createdAt).toLocaleString("id-ID")}
                  </td>
                  <td className="px-5 py-4 font-bold text-blue-400">
                    <span className="px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-[10px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-zinc-300">
                    {log.actor}
                  </td>
                  <td className="px-5 py-4 text-zinc-400">
                    {log.target}
                  </td>
                  <td className="px-5 py-4 font-mono text-[11px] text-zinc-400 max-w-xs truncate">
                    {log.details ? JSON.stringify(log.details) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
