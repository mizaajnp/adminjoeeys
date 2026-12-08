import { NextRequest, NextResponse } from "next/server";
import { safeSecretEquals } from "@/lib/security/timing";
import { runPaymentWorkerTick } from "@/lib/services/reconciliationService";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // Authorization check via CRON_SECRET
  const expectedSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const cronHeader = request.headers.get("x-cron-secret");

  const providedSecret =
    cronHeader || (authHeader ? authHeader.replace("Bearer ", "").trim() : "");

  if (!safeSecretEquals(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runPaymentWorkerTick();
    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("[RECONCILE_ROUTE_ERROR]", error);
    return NextResponse.json(
      { error: "Internal reconciliation error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
