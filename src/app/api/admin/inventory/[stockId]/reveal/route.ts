import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { revealInventoryItem } from "@/lib/services/inventoryService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    stockId: string;
  };
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const productId = body.productId;

    if (!productId) {
      return NextResponse.json(
        { error: "productId is required" },
        { status: 400 }
      );
    }

    const payload = await revealInventoryItem(
      productId,
      params.stockId,
      `admin:${admin.email}`
    );

    if (!payload) {
      return NextResponse.json(
        { error: "Item stok tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, payload });
  } catch (error) {
    console.error("[ADMIN_INVENTORY_REVEAL_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal membuka payload stok" },
      { status: 500 }
    );
  }
}
