"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const auth = getClientAuth();
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const idToken = await userCredential.user.getIdToken();

      // Exchange ID token for secure server session cookie
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Gagal membuat sesi login");
      }

      router.push("/admin");
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Terjadi kesalahan saat login");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-[calc(100svh-2rem)] sm:min-h-[calc(100svh-3rem)] lg:min-h-[calc(100svh-4rem)] items-center justify-center px-2 py-8 bg-[#fffaf7]">
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[#f5c9d6]/30 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-white border border-[#efdde2] shadow-[0_20px_70px_-25px_rgba(120,59,83,0.2)] relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="relative block w-44 h-36 mx-auto mb-5" aria-label="Kembali ke j0eeys Premiums">
            <Image src="/brand/logo-vertical.webp" alt="j0eeys Premiums" fill sizes="176px" className="object-contain" priority />
          </Link>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#b83d64]">
            <LockKeyhole className="h-3 w-3" aria-hidden="true" /> Ruang Admin
          </div>
          <h1 className="text-2xl font-bold text-[#392c35] tracking-tight">
            Selamat datang kembali.
          </h1>
          <p className="text-xs text-[#806b76] max-w-xs mx-auto">
            Kelola produk, stok, pesanan, dan pembayaran toko Anda.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-medium text-[#66515e] mb-1.5">
              Email Admin
            </label>
            <input
              type="email"
              id="admin-email"
              name="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@email.com"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] focus:ring-1 focus:ring-[#b83d64] text-sm transition"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="admin-password" className="block text-xs font-medium text-[#66515e]">
                Password
              </label>
            </div>
            <input
              type="password"
              id="admin-password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffaf7] border border-[#efdde2] text-[#392c35] placeholder-[#806b76] focus:outline-none focus:border-[#b83d64] focus:ring-1 focus:ring-[#b83d64] text-sm transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#b83d64] text-white hover:bg-[#9c3054] font-semibold text-sm transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm active:scale-[0.99] flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Memproses...</span>
              </>
            ) : (
              "Masuk ke Dashboard"
            )}
          </button>
        </form>

        <div className="pt-5 text-center border-t border-[#efdde2]">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#806b76] hover:text-[#b83d64] transition">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Kembali ke toko
          </Link>
        </div>
      </div>
    </div>
  );
}
