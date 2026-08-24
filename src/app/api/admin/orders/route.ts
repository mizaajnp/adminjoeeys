import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData } from "@/lib/firebase/rtdb";
import type { Order, OrderStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as OrderStatus | null;

  try {
    const ordersMap = (await getData<Record<string, Order>>("orders")) || {};
    let orders = Object.values(ordersMap);

    if (status && status !== ("ALL" as unknown as OrderStatus)) {
      orders = orders.filter((o) => o.status === status);
    }

    // Sort by createdAt descending
    orders.sort((a, b) => b.createdAt - a.createdAt);

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("[ADMIN_ORDERS_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar pesanan" },
      { status: 500 }
    );
  }
}
