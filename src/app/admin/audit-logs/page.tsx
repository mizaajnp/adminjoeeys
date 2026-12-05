"use client";

import { Fragment, useState, useEffect } from "react";
import type { AuditLog } from "@/types/database";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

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
          <h1 className="text-2xl font-bold text-[#392c35] tracking-tight">
            Audit Log Sistem
          </h1>
          <p className="text-xs text-[#806b76] mt-1">
            Riwayat seluruh aktivitas administratif, mutasi stok, transaksi, dan pengiriman produk
          </p>
        </div>
        <button
          onClick={fetchLogs}
          className="px-3.5 py-2 rounded-lg bg-[#fff0f3] hover:bg-[#f1dbe2] text-[#53414d] text-xs font-medium border border-[#efdde2] transition self-start flex items-center gap-2"
        >
          <span>🔄</span> Refresh Log
        </button>
      </div>

      {/* Filter Bar  */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#efdde2]">
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {[
            { id: "ALL", label: `Semua (${logs.length})` },
            { id: "ORDER", label: "Order" },
            { id: "QRISGATE", label: "QRISGate" },
            { id: "PAYMENT", label: "Payment" },
            { id: "FULFILLMENT", label: "Fulfillment" },
            { id: "PRODUCT", label: "Produk" },
            { id: "STOCK", label: "Stok" },
            { id: "ADMIN", label: "Admin" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterAction(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filterAction === tab.id
                  ? "bg-[#b83d64] text-white font-semibold"
                  : "text-[#806b76] hover:text-[#53414d] hover:bg-[#fff0f3]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari aksi / actor / target..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-xs text-[#53414d] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64]"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-16 text-center text-xs text-[#806b76]">Memuat audit log...</div>
      ) : filteredLogs.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white border border-[#efdde2] text-[#806b76] text-xs">
          Belum ada catatan aktivitas di log audit.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#efdde2] bg-white shadow-sm">
          <table className="w-full text-left text-xs text-[#66515e]">
            <thead className="bg-[#fff6f7] text-[11px] uppercase tracking-wider text-[#806b76] font-semibold border-b border-[#efdde2]">
              <tr>
                <th className="px-5 py-3.5">Waktu</th>
                <th className="px-5 py-3.5">Aksi / Event</th>
                <th className="px-5 py-3.5">Pelaku (Actor)</th>
                <th className="px-5 py-3.5">Target Node</th>
                <th className="px-5 py-3.5">Detail Tambahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efdde2] font-mono text-xs">
              {filteredLogs.map((log) => {
                const isExpanded = expandedLogId === log.id;
                const hasDetails = Boolean(log.details && Object.keys(log.details).length > 0);
                return (
                  <Fragment key={log.id}>
                    <tr className="hover:bg-[#fff0f3]/60 transition">
                      <td className="px-5 py-4 font-sans text-[#806b76] whitespace-nowrap text-[11px]">
                        {new Date(log.createdAt).toLocaleString("id-ID")}
                      </td>
                      <td className="px-5 py-4 font-bold text-[#b83d64]">
                        <span className="px-2 py-0.5 rounded bg-[#fff0f3] border border-[#efdde2] text-[10px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#66515e]">
                        {log.actor}
                      </td>
                      <td className="px-5 py-4 text-[#806b76]">
                        {log.target}
                      </td>
                      <td className="px-5 py-4 font-sans text-[11px] text-[#806b76] max-w-xs">
                        {hasDetails ? (
                          <button
                            type="button"
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                            className="inline-flex items-center gap-2 text-left hover:text-[#392c35] transition"
                          >
                            <span className="font-mono truncate max-w-[180px]">
                              {JSON.stringify(log.details)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#fff0f3] border border-[#efdde2] text-[10px] font-medium text-[#b83d64] shrink-0">
                              {isExpanded ? "Tutup" : "Lihat Detail"}
                            </span>
                          </button>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                    </tr>
                    {isExpanded && hasDetails && (
                      <tr className="bg-[#fffaf7]">
                        <td colSpan={5} className="px-5 py-3">
                          <pre className="p-3 rounded-lg bg-white border border-[#efdde2] text-[11px] text-[#53414d] font-mono overflow-x-auto select-all">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
