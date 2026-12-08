import { createHash } from "crypto";
import type { Product } from "@/types/database";

export const CANVA_INVITE_URL_REGEX =
  /https:\/\/(?:www\.)?canva\.com\/brand\/join\?[^\s"'<>]+/i;

export const CLAIM_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export function extractCanvaInviteUrl(
  textPayload: string | null | undefined
): string | null {
  if (!textPayload) return null;
  const match = textPayload.match(CANVA_INVITE_URL_REGEX);
  if (!match) return null;

  const candidate = match[0];
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== "www.canva.com" && host !== "canva.com") return null;
    if (parsed.pathname !== "/brand/join") return null;
    const token = parsed.searchParams.get("token")?.trim();
    if (!token) return null;
    return candidate;
  } catch {
    return null;
  }
}

export function getProductCanvaInviteUrl(
  product: Pick<Product, "type" | "textPayload" | "canvaInviteUrl"> | null | undefined
): string | null {
  if (!product || product.type === "TELEGRAM_FILE") return null;
  const fromField = extractCanvaInviteUrl(product.canvaInviteUrl);
  if (fromField) return fromField;
  if (product.type === "TEXT") {
    return extractCanvaInviteUrl(product.textPayload);
  }
  return null;
}

export function isCanvaInviteProduct(
  product: Pick<Product, "type" | "textPayload" | "canvaInviteUrl"> | null | undefined
): boolean {
  return Boolean(getProductCanvaInviteUrl(product));
}

export function getPublicAppOrigin(): string | null {
  const candidates = [
    process.env.APP_URL?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//i, "")}`
      : undefined,
    process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim().replace(/^https?:\/\//i, "")}`
      : undefined,
  ];

  for (const candidate of candidates) {
    if (!candidate || !URL.canParse(candidate)) continue;
    try {
      const parsed = new URL(candidate);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !parsed.username &&
        !parsed.password
      ) {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }

  return null;
}

export function buildClaimUrl(token: string): string {
  const origin = getPublicAppOrigin();
  return origin ? `${origin}/claim/${token}` : `/claim/${token}`;
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token.trim().toLowerCase()).digest("hex");
}

export function formatCanvaClaimPayload(
  textPayload: string,
  claimUrl: string,
  customerEmail: string | null,
  maxUses: number
): string {
  const matchedUrl = extractCanvaInviteUrl(textPayload);
  const trimmed = textPayload.trim();
  const isStandaloneUrl = Boolean(matchedUrl && trimmed === matchedUrl);

  const emailLine = customerEmail
    ? `Email Terdaftar: ${customerEmail}`
    : "Email: Isi email akun Canva Anda di halaman klaim";
  const quotaLine = `Kuota Klaim: ${maxUses}x pakai · berlaku 7 hari`;
  const reminderLine = customerEmail
    ? `Pastikan Anda sudah login Canva dengan email ${customerEmail} sebelum klik tombol Klaim.`
    : "Pastikan Anda sudah login dengan akun Canva yang benar sebelum klik tombol Klaim.";

  if (isStandaloneUrl || !matchedUrl) {
    return [
      `Link Klaim Undangan Canva (Khusus Pesanan Anda):`,
      claimUrl,
      ``,
      emailLine,
      quotaLine,
      reminderLine,
    ].join("\n");
  }

  const swappedText = textPayload.replace(CANVA_INVITE_URL_REGEX, claimUrl).trim();
  return [
    swappedText,
    ``,
    emailLine,
    quotaLine,
    reminderLine,
  ].join("\n");
}
