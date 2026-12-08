import { NextRequest, NextResponse } from "next/server";
import {
  createAdminSessionCookie,
  resolveOrBootstrapAdmin,
  SESSION_COOKIE_NAME,
  SESSION_EXPIRES_IN_MS,
} from "@/lib/auth";
import { getAdminAuth } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const idToken = body?.idToken;

    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json(
        { error: "idToken is required" },
        { status: 400 }
      );
    }

    const decoded = await getAdminAuth().verifyIdToken(idToken, true);
    const admin = await resolveOrBootstrapAdmin(decoded.uid, decoded.email);
    if (!admin) {
      return NextResponse.json(
        { error: "Akun ini tidak memiliki akses admin" },
        { status: 403 }
      );
    }

    const sessionCookie = await createAdminSessionCookie(idToken);

    const response = NextResponse.json({ success: true });
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: sessionCookie,
      maxAge: SESSION_EXPIRES_IN_MS / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("[SESSION_COOKIE_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to create session cookie" },
      { status: 401 }
    );
  }
}
