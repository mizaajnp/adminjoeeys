import { createHash } from "crypto";
import { getAdminDatabase } from "./admin";
import type { AuditLog } from "@/types/database";

/**
 * Calculates SHA-256 hash of a payload for deduplication.
 * Preserves case for license keys as specified in PRD Section 17.2.
 */
export function calculatePayloadHash(payload: string): string {
  const normalized = payload.trim().replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized).digest("hex");
}

/**
 * Reads data at a specific path in Firebase Realtime Database.
 */
export async function getData<T>(path: string): Promise<T | null> {
  const db = getAdminDatabase();
  const snapshot = await db.ref(path).get();
  if (!snapshot.exists()) return null;
  return snapshot.val() as T;
}

/** Bounded indexed queue read, so processed webhook history is not downloaded. */
export async function getUnprocessedEvents<T>(): Promise<Record<string, T>> {
  const snapshot = await getAdminDatabase().ref("qrisgateInbox")
    .orderByChild("processedAt").equalTo(null).limitToFirst(100).get();
  return snapshot.exists() ? snapshot.val() as Record<string, T> : {};
}

/**
 * Recursively converts undefined values to null for Firebase RTDB compatibility.
 */
export function sanitizeForFirebase<T>(obj: T): T {
  if (obj === undefined) return null as unknown as T;
  if (obj === null || typeof obj !== "object") return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitizeForFirebase) as unknown as T;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) {
      sanitized[key] = null;
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitizeForFirebase(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized as unknown as T;
}

/**
 * Writes/overwrites data at a specific path.
 */
export async function setData<T>(path: string, data: T): Promise<void> {
  const db = getAdminDatabase();
  await db.ref(path).set(sanitizeForFirebase(data));
}

/**
 * Performs atomic multi-location updates.
 */
export async function updatePaths(updates: Record<string, unknown>): Promise<void> {
  const db = getAdminDatabase();
  await db.ref().update(sanitizeForFirebase(updates));
}

/**
 * Removes data at a specific path.
 */
export async function removeData(path: string): Promise<void> {
  const db = getAdminDatabase();
  await db.ref(path).remove();
}

/**
 * Generates a new auto-push key for a given path.
 */
export function generatePushKey(path: string): string {
  const db = getAdminDatabase();
  const pushRef = db.ref(path).push();
  return pushRef.key!;
}

/**
 * Runs a transactional update on a specific node.
 */
export async function runTransaction<T>(
  path: string,
  transactionUpdate: (currentData: T | null) => T | undefined | null
): Promise<{ committed: boolean; snapshot: T | null }> {
  const db = getAdminDatabase();
  const ref = db.ref(path);
  const result = await ref.transaction(transactionUpdate);
  return {
    committed: result.committed,
    snapshot: result.snapshot.exists() ? (result.snapshot.val() as T) : null,
  };
}

/**
 * Records an audit log entry under /auditLogs/{logId}.
 */
export async function logAudit(
  action: string,
  actor: string,
  target: string,
  details?: Record<string, unknown>
): Promise<void> {
  try {
    const db = getAdminDatabase();
    const logId = db.ref("auditLogs").push().key;
    if (!logId) return;

    const auditEntry: AuditLog = {
      id: logId,
      action,
      actor,
      target,
      details: details || null,
      createdAt: Date.now(),
    };

    await db.ref(`auditLogs/${logId}`).set(auditEntry);
  } catch (error) {
    console.error("[AUDIT_LOG_ERROR] Failed to record audit log:", error);
  }
}
