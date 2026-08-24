import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { retryFulfillment } from "@/lib/services/fulfillmentService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    orderId: string;
  };
}

export async function POST(_request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await retryFulfillment(
      params.orderId,
      `admin:${admin.email}`
    );
    return NextResponse.json({ success: true, fulfillment: result });
  } catch (error) {
    console.error("[ADMIN_RETRY_FULFILLMENT_ERROR]", error);
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal melakukan retry fulfillment" },
      { status: 500 }
    );
  }
}
