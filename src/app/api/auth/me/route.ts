import { NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      uid: admin.uid,
      email: admin.email,
      role: admin.role,
    },
  });
}
