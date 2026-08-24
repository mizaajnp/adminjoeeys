import { NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData } from "@/lib/firebase/rtdb";
import type { AuditLog } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const logsMap = (await getData<Record<string, AuditLog>>("auditLogs")) || {};
    const logs = Object.values(logsMap);

    // Sort by createdAt descending, limit to 100 recent entries
    logs.sort((a, b) => b.createdAt - a.createdAt);

    return NextResponse.json({ logs: logs.slice(0, 100) });
  } catch (error) {
    console.error("[ADMIN_AUDIT_LOGS_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil audit log" },
      { status: 500 }
    );
  }
}
