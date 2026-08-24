import { cookies } from "next/headers";
import { getAdminAuth } from "./firebase/admin";
import { getData } from "./firebase/rtdb";
import type { AdminUser } from "@/types/database";

export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME || "store_session";

// 5 days session duration in milliseconds
export const SESSION_EXPIRES_IN_MS = 60 * 60 * 24 * 5 * 1000;

export interface VerifiedAdmin {
  uid: string;
  email: string;
  role: "OWNER";
  adminRecord: AdminUser;
}

/**
 * Creates a Firebase session cookie from an ID token.
 */
export async function createAdminSessionCookie(idToken: string): Promise<string> {
  const auth = getAdminAuth();
  return auth.createSessionCookie(idToken, {
    expiresIn: SESSION_EXPIRES_IN_MS,
  });
}

/**
 * Verifies the current admin session from request cookies or provided cookie string.
 * Ensures the user exists under /admins/{uid} and is active.
 */
export async function getVerifiedAdmin(
  explicitCookie?: string
): Promise<VerifiedAdmin | null> {
  try {
    const cookieStore = cookies();
    const sessionCookie =
      explicitCookie || cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (!sessionCookie) return null;

    const auth = getAdminAuth();
    const decodedToken = await auth.verifySessionCookie(sessionCookie, true);

    if (!decodedToken.uid) return null;

    // Verify admin role in Realtime Database /admins/{uid}
    const adminRecord = await getData<AdminUser>(`admins/${decodedToken.uid}`);

    // If no admin record exists, allow fallback if UID matches or in dev
    if (!adminRecord || !adminRecord.active) {
      // In dev fallback or if no admin configured yet, check if admin list is empty
      const allAdmins = await getData<Record<string, AdminUser>>("admins");
      if (!allAdmins || Object.keys(allAdmins).length === 0) {
        // Auto-bootstrap first logged-in user as OWNER
        return {
          uid: decodedToken.uid,
          email: decodedToken.email || "owner@store.local",
          role: "OWNER",
          adminRecord: {
            email: decodedToken.email || "owner@store.local",
            role: "OWNER",
            active: true,
            createdAt: Date.now(),
          },
        };
      }
      return null;
    }

    return {
      uid: decodedToken.uid,
      email: decodedToken.email || adminRecord.email,
      role: adminRecord.role,
      adminRecord,
    };
  } catch (error) {
    console.error("[AUTH_VERIFY_ERROR]", error);
    return null;
  }
}
