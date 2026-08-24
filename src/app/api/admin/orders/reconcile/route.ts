import { NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { reconcilePendingOrders } from "@/lib/services/reconciliationService";

export const dynamic = "force-dynamic";

export async function POST() {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await reconcilePendingOrders();
    return NextResponse.json({
      success: true,
      message: `Pemeriksaan selesai. ${result.expiredCount} pesanan expired (stok dikembalikan), ${result.settledCount} pesanan terbayar diproses.`,
      ...result,
    });
  } catch (error: unknown) {
    console.error("[ADMIN_RECONCILE_ROUTE_ERROR]", error);
    const message = error instanceof Error ? error.message : "Gagal memproses rekonsiliasi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
