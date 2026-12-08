import { cookies } from "next/headers";
import { getAdminAuth } from "./firebase/admin";
import { getData, runTransaction } from "./firebase/rtdb";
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
 * Resolves an active admin in `/admins/{uid}`, or atomically bootstraps
 * the very first signed-in user as OWNER only if `/admins` is completely empty.
 */
export async function resolveOrBootstrapAdmin(
  uid: string,
  email: string | undefined
): Promise<VerifiedAdmin | null> {
  if (!uid) return null;

  const adminRecord = await getData<AdminUser>(`admins/${uid}`);
  if (adminRecord) {
    if (!adminRecord.active) return null;
    return {
      uid,
      email: email || adminRecord.email,
      role: adminRecord.role,
      adminRecord,
    };
  }

  const allAdmins = await getData<Record<string, AdminUser>>("admins");
  if (allAdmins && Object.keys(allAdmins).length > 0) {
    return null;
  }

  const ownerRecord: AdminUser = {
    email: email || "owner@store.local",
    role: "OWNER",
    active: true,
    createdAt: Date.now(),
  };

  const bootstrapTx = await runTransaction<Record<string, AdminUser>>(
    "admins",
    (current) => {
      if (current && Object.keys(current).length > 0) {
        return;
      }
      return { [uid]: ownerRecord };
    }
  );

  if (!bootstrapTx.committed || !bootstrapTx.snapshot?.[uid]) {
    return null;
  }

  const persisted = bootstrapTx.snapshot[uid];
  return {
    uid,
    email: email || persisted.email,
    role: persisted.role,
    adminRecord: persisted,
  };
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

    return resolveOrBootstrapAdmin(decodedToken.uid, decodedToken.email);
  } catch (error) {
    console.error("[AUTH_VERIFY_ERROR]", error);
    return null;
  }
}
