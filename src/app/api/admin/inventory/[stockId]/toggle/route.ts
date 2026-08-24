import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { toggleInventoryStatus } from "@/lib/services/inventoryService";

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
    const { productId, targetStatus } = body;

    if (!productId || !targetStatus) {
      return NextResponse.json(
        { error: "productId and targetStatus are required" },
        { status: 400 }
      );
    }

    if (targetStatus !== "AVAILABLE" && targetStatus !== "DISABLED") {
      return NextResponse.json(
        { error: "targetStatus must be AVAILABLE or DISABLED" },
        { status: 400 }
      );
    }

    const updated = await toggleInventoryStatus(
      productId,
      params.stockId,
      targetStatus,
      `admin:${admin.email}`
    );

    return NextResponse.json({ success: true, item: updated });
  } catch (error) {
    console.error("[ADMIN_INVENTORY_TOGGLE_ERROR]", error);
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal mengubah status item stok" },
      { status: 500 }
    );
  }
}
