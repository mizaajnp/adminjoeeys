"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface ClaimMetadata {
  orderId: string;
  productName: string;
  customerEmail: string | null;
  maxUses: number;
  usedCount: number;
  remainingUses: number;
  expired: boolean;
  expiresAt: number;
  lastClaimedAt: number | null;
}

export default function ClaimInviteClient({
  token,
  telegramBotUrl,
  botUsername,
}: {
  token: string;
  telegramBotUrl: string;
  botUsername: string;
}) {
  const [claim, setClaim] = useState<ClaimMetadata | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(`/api/store/claim/${encodeURIComponent(token)}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        data?: ClaimMetadata;
      } | null;

      if (!response.ok || !payload?.data) {
        setLoadError(payload?.error || "Link klaim tidak ditemukan atau tidak valid.");
        return;
      }

      setClaim(payload.data);
      if (payload.data.customerEmail) {
        setEmailInput(payload.data.customerEmail);
      }
    } catch {
      setLoadError("Gagal memuat data klaim. Periksa koneksi internet Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  async function handleRedeem(event: React.FormEvent) {
    event.preventDefault();
    if (!claim || redeeming) return;

    setRedeeming(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/store/claim/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(emailInput.trim() ? { email: emailInput.trim().toLowerCase() } : {}),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        data?: {
          redirectUrl: string;
          customerEmail: string;
          usedCount: number;
          maxUses: number;
          remainingUses: number;
        };
      } | null;

      if (!response.ok || !payload?.data?.redirectUrl) {
        setErrorMessage(payload?.error || "Klaim undangan gagal diproses.");
        setRedeeming(false);
        return;
      }

      const target = payload.data.redirectUrl;
      setRedirectUrl(target);
      setClaim((prev) =>
        prev
          ? {
              ...prev,
              customerEmail: payload.data!.customerEmail,
              usedCount: payload.data!.usedCount,
              remainingUses: payload.data!.remainingUses,
            }
          : prev
      );

      window.location.assign(target);
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Silakan coba lagi.");
      setRedeeming(false);
    }
  }

  if (loading) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <Loader2 size={28} className="animate-spin text-[#1d4ed8]" />
          <h1>Memeriksa Link Klaim...</h1>
          <p>Mohon tunggu sebentar, sistem sedang memvalidasi kuota undangan Anda.</p>
        </div>
      </section>
    );
  }

  if (loadError || !claim) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <AlertTriangle size={30} className="text-[#dc2626]" />
          <h1>Link Klaim Tidak Valid</h1>
          <p>{loadError || "Link klaim tidak ditemukan."}</p>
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
              Bantuan @{botUsername} <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
    );
  }

  const expiryText = new Date(claim.expiresAt).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  if (redirectUrl) {
    return (
      <section className="brand-container order-shell">
        <div className="order-card claim-card">
          <div className="delivered-badge">
            <CheckCircle2 size={17} />
            <span>KLAIM TERVERIFIKASI</span>
          </div>
          <h1>Mengarahkan ke Undangan Canva...</h1>
          <p className="delivered-sub">
            Email tercatat: <strong>{claim.customerEmail}</strong>. Jika halaman Canva tidak
            terbuka otomatis dalam beberapa detik, klik tombol di bawah ini.
          </p>
          <div className="claim-actions">
            <a
              href={redirectUrl}
              rel="noopener noreferrer"
              className="brand-button"
            >
              Buka Undangan Canva Sekarang
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            <Link href="/#katalog" className="secondary-button">
              Kembali ke Katalog
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (claim.expired) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <XCircle size={30} className="text-[#dc2626]" />
          <h1>Masa Berlaku Link Klaim Berakhir</h1>
          <p>
            Link klaim untuk Order <strong>#{claim.orderId}</strong> ({claim.productName}) sudah
            melewati batas waktu pada {expiryText}. Hubungi admin di bot Telegram jika masih butuh
            bantuan.
          </p>
          <div className="order-state-actions">
            <a
              href={telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="brand-button"
            >
              <Send size={15} /> Hubungi @{botUsername}
              <ArrowUpRight size={15} />
            </a>
            <Link href="/#katalog" className="secondary-button">
              Kembali ke Katalog
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (claim.remainingUses <= 0) {
    return (
      <section className="brand-container order-shell">
        <div className="order-state-card">
          <XCircle size={30} className="text-[#dc2626]" />
          <h1>Link Klaim Sudah Digunakan</h1>
          <p>
            Kuota undangan untuk Order <strong>#{claim.orderId}</strong> ({claim.usedCount}/
            {claim.maxUses}) telah terpakai seluruhnya
            {claim.customerEmail ? ` untuk akun ${claim.customerEmail}` : ""}.
          </p>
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
              Bantuan @{botUsername} <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="brand-container order-shell">
      <div className="order-topbar">
        <Link href="/#katalog" className="order-back-link">
          <ArrowLeft size={15} /> Kembali ke Katalog
        </Link>
        <div className="order-id-pill">
          <span>ORDER ID:</span>
          <code>{claim.orderId}</code>
        </div>
      </div>

      <div className="order-card claim-card">
        <div className="order-card-head">
          <div>
            <span className="telemetry-label">KLAIM UNDANGAN TIM CANVA</span>
            <h1>{claim.productName}</h1>
          </div>
          <span className="claim-quota-badge">
            {claim.remainingUses} / {claim.maxUses} KLAIM TERSISA
          </span>
        </div>

        <form onSubmit={handleRedeem} className="claim-form">
          {claim.customerEmail ? (
            <div className="claim-email-locked">
              <span className="checkout-field-label">EMAIL CANVA TERDAFTAR</span>
              <div className="claim-email-value">
                <Mail size={16} aria-hidden="true" />
                <strong>{claim.customerEmail}</strong>
              </div>
              <p>
                Pastikan Anda sudah login di aplikasi atau browser Canva menggunakan email di atas
                sebelum menekan tombol klaim. Link hanya dapat digunakan{" "}
                <strong>{claim.remainingUses} kali lagi</strong> (berlaku s/d {expiryText}).
              </p>
            </div>
          ) : (
            <div className="checkout-field">
              <label htmlFor="claim-email-input" className="checkout-field-label">
                MASUKKAN EMAIL AKUN CANVA ANDA (WAJIB)
              </label>
              <input
                id="claim-email-input"
                type="email"
                required
                maxLength={150}
                value={emailInput}
                disabled={redeeming}
                onChange={(event) => setEmailInput(event.target.value)}
                placeholder="nama@email.com"
                className="checkout-input"
              />
              <p className="checkout-help">
                Email akan dicatat pada pesanan #{claim.orderId} untuk verifikasi member tim Canva.
                Kuota tersisa: {claim.remainingUses}x (berlaku s/d {expiryText}).
              </p>
            </div>
          )}

          {errorMessage && (
            <div className="checkout-error-box" role="alert">
              {errorMessage}
            </div>
          )}

          <button type="submit" disabled={redeeming} className="checkout-submit-btn">
            {redeeming ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                Memproses Klaim Undangan...
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden="true" />
                Klaim &amp; Masuk Tim Canva
                <ArrowUpRight size={16} aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
