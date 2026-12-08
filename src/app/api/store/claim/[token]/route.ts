import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getData, logAudit, runTransaction, updatePaths } from "@/lib/firebase/rtdb";
import { getProductCanvaInviteUrl, hashClaimToken } from "@/lib/store/canvaInvite";
import { checkScopedRateLimit, getClientIpKey } from "@/lib/store/webOrderAuth";
import type { InviteClaimRecord, Order, Product } from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLAIM_TOKEN_REGEX = /^[a-f0-9]{64}$/i;

const redeemBodySchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Masukkan alamat email akun Canva yang valid.")
      .max(150)
      .optional(),
  })
  .strict();

interface RouteParams {
  params: { token: string };
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  if (!CLAIM_TOKEN_REGEX.test(params.token)) {
    return NextResponse.json(
      { error: "Link klaim tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  const claim = await getData<InviteClaimRecord>(
    `inviteClaims/${hashClaimToken(params.token)}`
  );
  if (!claim) {
    return NextResponse.json(
      { error: "Link klaim tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      data: {
        orderId: claim.orderId,
        productName: claim.productName,
        customerEmail: claim.customerEmail,
        maxUses: claim.maxUses,
        usedCount: claim.usedCount,
        remainingUses: Math.max(0, claim.maxUses - claim.usedCount),
        expired: Date.now() > claim.expiresAt,
        expiresAt: claim.expiresAt,
        lastClaimedAt: claim.lastClaimedAt ?? null,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  if (!CLAIM_TOKEN_REGEX.test(params.token)) {
    return NextResponse.json(
      { error: "Link klaim tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  const rateLimit = await checkScopedRateLimit(
    "webClaimRateLimit",
    getClientIpKey(request),
    12,
    10 * 60 * 1000
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan klaim. Silakan tunggu beberapa menit sebelum mencoba lagi." },
      {
        status: 429,
        headers: rateLimit.retryAfterSec
          ? { "Retry-After": String(rateLimit.retryAfterSec) }
          : undefined,
      }
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = redeemBodySchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Masukkan alamat email akun Canva Anda yang valid terlebih dahulu.",
      },
      { status: 400 }
    );
  }

  const tokenHash = hashClaimToken(params.token);
  const existingClaim = await getData<InviteClaimRecord>(`inviteClaims/${tokenHash}`);
  if (!existingClaim) {
    return NextResponse.json(
      { error: "Link klaim tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  const suppliedEmail = parsed.data.email || null;
  let effectiveEmail: string;

  if (existingClaim.customerEmail) {
    const registeredEmail = existingClaim.customerEmail.trim().toLowerCase();
    if (suppliedEmail && suppliedEmail !== registeredEmail) {
      return NextResponse.json(
        { error: "Email tidak sesuai dengan email yang didaftarkan saat pemesanan." },
        { status: 403 }
      );
    }
    effectiveEmail = registeredEmail;
  } else {
    if (!suppliedEmail) {
      return NextResponse.json(
        { error: "Masukkan alamat email akun Canva Anda yang valid terlebih dahulu." },
        { status: 400 }
      );
    }
    effectiveEmail = suppliedEmail;
  }

  let failureReason: "NOT_FOUND" | "EXPIRED" | "EXHAUSTED" | null = null;
  const now = Date.now();

  const txResult = await runTransaction<InviteClaimRecord>(
    `inviteClaims/${tokenHash}`,
    (current) => {
      failureReason = null;
      if (!current) {
        failureReason = "NOT_FOUND";
        return;
      }
      if (now > current.expiresAt) {
        failureReason = "EXPIRED";
        return;
      }
      if (current.usedCount >= current.maxUses) {
        failureReason = "EXHAUSTED";
        return;
      }
      return {
        ...current,
        usedCount: current.usedCount + 1,
        lastClaimedAt: now,
        customerEmail: current.customerEmail || effectiveEmail,
        claimedByEmails: [...(current.claimedByEmails || []), effectiveEmail],
      };
    }
  );

  if (!txResult.committed || !txResult.snapshot) {
    if (failureReason === "EXPIRED") {
      return NextResponse.json(
        { error: "Masa berlaku link klaim sudah berakhir. Hubungi support jika butuh bantuan." },
        { status: 410 }
      );
    }
    if (failureReason === "EXHAUSTED") {
      return NextResponse.json(
        { error: "Link klaim sudah digunakan seluruhnya dan tidak dapat dipakai lagi." },
        { status: 410 }
      );
    }
    return NextResponse.json(
      { error: "Link klaim tidak ditemukan atau tidak valid." },
      { status: 404 }
    );
  }

  const updatedClaim = txResult.snapshot;

  if (!existingClaim.customerEmail) {
    const order = await getData<Order>(`orders/${updatedClaim.orderId}`);
    if (order) {
      await updatePaths({
        [`orders/${updatedClaim.orderId}/customerEmail`]: effectiveEmail,
        ...(!order.customerContact
          ? { [`orders/${updatedClaim.orderId}/customerContact`]: effectiveEmail }
          : {}),
        [`inviteClaimsByOrder/${updatedClaim.orderId}/customerEmail`]: effectiveEmail,
      });
    }
  }

  const product = await getData<Product>(`products/${updatedClaim.productId}`);
  const redirectUrl =
    getProductCanvaInviteUrl(product) || updatedClaim.targetUrl;

  await logAudit("CANVA_CLAIM_REDEEMED", `claim:${effectiveEmail}`, `order:${updatedClaim.orderId}`, {
    email: effectiveEmail,
    usedCount: updatedClaim.usedCount,
    maxUses: updatedClaim.maxUses,
  });

  return NextResponse.json(
    {
      data: {
        redirectUrl,
        orderId: updatedClaim.orderId,
        productName: updatedClaim.productName,
        customerEmail: effectiveEmail,
        usedCount: updatedClaim.usedCount,
        maxUses: updatedClaim.maxUses,
        remainingUses: Math.max(0, updatedClaim.maxUses - updatedClaim.usedCount),
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
