import {
  calculatePayloadHash,
  getData,
  updatePaths,
  logAudit,
  generatePushKey,
} from "@/lib/firebase/rtdb";
import type {
  InventoryItem,
  InventoryStatus,
  ProductStats,
  InventoryImport,
} from "@/types/database";

/**
 * Masks sensitive inventory payload string for safe UI presentation.
 * E.g. "email@domain.com|password123" -> "em***@domain.com | ********"
 */
export function maskPayload(payload: string): string {
  if (!payload) return "";
  const trimmed = payload.trim();

  if (trimmed.includes("|")) {
    const parts = trimmed.split("|");
    const userPart = parts[0] || "";
    const passPart = parts[1] || "";

    const maskedUser =
      userPart.length > 4
        ? userPart.slice(0, 2) + "***@" + userPart.split("@")[1] || userPart.slice(-2)
        : "***";

    return `${maskedUser} | ${"*".repeat(Math.min(passPart.length || 8, 8))}`;
  }

  if (trimmed.length > 8) {
    return `${trimmed.slice(0, 4)}-****-****-${trimmed.slice(-2)}`;
  }

  return `${trimmed.slice(0, 2)}****`;
}

/**
 * Parses raw text containing one payload per line.
 */
export function parseBulkText(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export interface ImportPreviewResult {
  validPayloads: string[];
  duplicatePayloads: string[];
  totalParsed: number;
}

/**
 * Previews bulk import, detecting duplicates against existing product inventory and within batch.
 */
export async function previewBulkImport(
  productId: string,
  rawPayloads: string[]
): Promise<ImportPreviewResult> {
  const existingMap =
    (await getData<Record<string, InventoryItem>>(`inventory/${productId}`)) || {};
  const existingHashes = new Set(
    Object.values(existingMap).map((item) => item.payloadHash)
  );

  const seenInBatch = new Set<string>();
  const validPayloads: string[] = [];
  const duplicatePayloads: string[] = [];

  for (const raw of rawPayloads) {
    const hash = calculatePayloadHash(raw);
    if (existingHashes.has(hash) || seenInBatch.has(hash)) {
      duplicatePayloads.push(raw);
    } else {
      seenInBatch.add(hash);
      validPayloads.push(raw);
    }
  }

  return {
    validPayloads,
    duplicatePayloads,
    totalParsed: rawPayloads.length,
  };
}

/**
 * Commits a batch of inventory items into RTDB with atomic indexing and stats.
 */
export async function commitBulkImport(
  productId: string,
  rawPayloads: string[],
  actor: string
): Promise<{ insertedCount: number; duplicateCount: number; batchId: string }> {
  const preview = await previewBulkImport(productId, rawPayloads);
  const now = Date.now();
  const batchId = `imp_${now}_${Math.random().toString(36).slice(2, 7)}`;

  if (preview.validPayloads.length === 0) {
    return {
      insertedCount: 0,
      duplicateCount: preview.duplicatePayloads.length,
      batchId,
    };
  }

  const updates: Record<string, unknown> = {};

  preview.validPayloads.forEach((payload, index) => {
    const stockId = `stk_${now}_${index}_${Math.random().toString(36).slice(2, 6)}`;
    const hash = calculatePayloadHash(payload);

    const item: InventoryItem = {
      id: stockId,
      productId,
      payload,
      payloadHash: hash,
      status: "AVAILABLE",
      orderId: null,
      reservedAt: null,
      soldAt: null,
      disabledAt: null,
      importBatchId: batchId,
      createdAt: now,
      updatedAt: now,
    };

    updates[`inventory/${productId}/${stockId}`] = item;
    updates[`inventoryByStatus/${productId}/AVAILABLE/${stockId}`] = true;
  });

  // Read current stats and increment available count
  const currentStats = (await getData<ProductStats>(
    `productStats/${productId}`
  )) || {
    available: 0,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: now,
  };

  const newStats: ProductStats = {
    ...currentStats,
    available: (currentStats.available || 0) + preview.validPayloads.length,
    updatedAt: now,
  };
  updates[`productStats/${productId}`] = newStats;

  // Record import batch
  const importRecord: InventoryImport = {
    id: batchId,
    productId,
    adminEmail: actor,
    totalInserted: preview.validPayloads.length,
    totalDuplicates: preview.duplicatePayloads.length,
    createdAt: now,
  };
  updates[`inventoryImports/${batchId}`] = importRecord;

  await updatePaths(updates);

  await logAudit("INVENTORY_IMPORT", actor, `product:${productId}`, {
    batchId,
    inserted: preview.validPayloads.length,
    duplicates: preview.duplicatePayloads.length,
  });

  return {
    insertedCount: preview.validPayloads.length,
    duplicateCount: preview.duplicatePayloads.length,
    batchId,
  };
}

export interface MaskedInventoryItem {
  id: string;
  productId: string;
  maskedPayload: string;
  status: InventoryStatus;
  orderId?: string | null;
  importBatchId?: string | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * Gets masked inventory items for admin UI list.
 */
export async function getInventoryList(
  productId: string,
  statusFilter?: InventoryStatus
): Promise<MaskedInventoryItem[]> {
  const itemsMap =
    (await getData<Record<string, InventoryItem>>(`inventory/${productId}`)) || {};

  let items = Object.values(itemsMap);
  if (statusFilter) {
    items = items.filter((i) => i.status === statusFilter);
  }

  // Sort by createdAt descending
  items.sort((a, b) => b.createdAt - a.createdAt);

  return items.map((item) => ({
    id: item.id,
    productId: item.productId,
    maskedPayload: maskPayload(item.payload),
    status: item.status,
    orderId: item.orderId,
    importBatchId: item.importBatchId,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));
}

/**
 * Reveals full unmasked payload for an admin.
 */
export async function revealInventoryItem(
  productId: string,
  stockId: string,
  actor: string
): Promise<string | null> {
  const item = await getData<InventoryItem>(`inventory/${productId}/${stockId}`);
  if (!item) return null;

  await logAudit("INVENTORY_REVEAL", actor, `stock:${stockId}`, {
    productId,
  });

  return item.payload;
}

/**
 * Toggles status between AVAILABLE and DISABLED.
 * Cannot mutate RESERVED or SOLD items.
 */
export async function toggleInventoryStatus(
  productId: string,
  stockId: string,
  targetStatus: "AVAILABLE" | "DISABLED",
  actor: string
): Promise<InventoryItem> {
  const item = await getData<InventoryItem>(`inventory/${productId}/${stockId}`);
  if (!item) {
    throw new Error(`Item stok ${stockId} tidak ditemukan`);
  }

  if (item.status === "SOLD" || item.status === "RESERVED") {
    throw new Error(
      `Tidak dapat mengubah status item yang sedang ${item.status}`
    );
  }

  if (item.status === targetStatus) {
    return item;
  }

  const now = Date.now();
  const oldStatus = item.status;
  const updatedItem: InventoryItem = {
    ...item,
    status: targetStatus,
    disabledAt: targetStatus === "DISABLED" ? now : null,
    updatedAt: now,
  };

  const updates: Record<string, unknown> = {
    [`inventory/${productId}/${stockId}`]: updatedItem,
    [`inventoryByStatus/${productId}/${oldStatus}/${stockId}`]: null,
    [`inventoryByStatus/${productId}/${targetStatus}/${stockId}`]: true,
  };

  // Update stats
  const currentStats = (await getData<ProductStats>(
    `productStats/${productId}`
  )) || {
    available: 0,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: now,
  };

  const newStats: ProductStats = {
    ...currentStats,
    available:
      targetStatus === "AVAILABLE"
        ? (currentStats.available || 0) + 1
        : Math.max(0, (currentStats.available || 0) - 1),
    disabled:
      targetStatus === "DISABLED"
        ? (currentStats.disabled || 0) + 1
        : Math.max(0, (currentStats.disabled || 0) - 1),
    updatedAt: now,
  };
  updates[`productStats/${productId}`] = newStats;

  await updatePaths(updates);

  await logAudit("INVENTORY_STATUS_TOGGLE", actor, `stock:${stockId}`, {
    productId,
    from: oldStatus,
    to: targetStatus,
  });

  return updatedItem;
}

/**
 * Deletes a single inventory item from database and updates product stats.
 * Items that are currently RESERVED or SOLD cannot be deleted.
 */
export async function deleteInventoryItem(
  productId: string,
  stockId: string,
  actor: string
): Promise<boolean> {
  const item = await getData<InventoryItem>(`inventory/${productId}/${stockId}`);
  if (!item) {
    throw new Error(`Item stok ${stockId} tidak ditemukan`);
  }

  if (item.status === "RESERVED" || item.status === "SOLD") {
    throw new Error(
      `Tidak dapat menghapus item stok yang sedang berstatus ${item.status}`
    );
  }

  const updates: Record<string, unknown> = {
    [`inventory/${productId}/${stockId}`]: null,
    [`inventoryByStatus/${productId}/${item.status}/${stockId}`]: null,
  };

  const currentStats = (await getData<ProductStats>(
    `productStats/${productId}`
  )) || {
    available: 0,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: Date.now(),
  };

  const now = Date.now();
  const newStats: ProductStats = {
    ...currentStats,
    available:
      item.status === "AVAILABLE"
        ? Math.max(0, (currentStats.available || 0) - 1)
        : currentStats.available || 0,
    disabled:
      item.status === "DISABLED"
        ? Math.max(0, (currentStats.disabled || 0) - 1)
        : currentStats.disabled || 0,
    updatedAt: now,
  };

  updates[`productStats/${productId}`] = newStats;
  await updatePaths(updates);

  await logAudit("INVENTORY_DELETE", actor, `stock:${stockId}`, {
    productId,
    payloadHash: item.payloadHash,
    status: item.status,
  });

  return true;
}

/**
 * Deletes multiple inventory items in bulk and updates product stats.
 */
export async function deleteBulkInventoryItems(
  productId: string,
  stockIds: string[],
  actor: string
): Promise<{ deletedCount: number }> {
  if (stockIds.length === 0) return { deletedCount: 0 };

  const existingMap =
    (await getData<Record<string, InventoryItem>>(`inventory/${productId}`)) || {};

  let availableRemoved = 0;
  let disabledRemoved = 0;
  const updates: Record<string, unknown> = {};
  const deletedIds: string[] = [];

  for (const stockId of stockIds) {
    const item = existingMap[stockId];
    if (!item) continue;
    if (item.status === "RESERVED" || item.status === "SOLD") continue;

    updates[`inventory/${productId}/${stockId}`] = null;
    updates[`inventoryByStatus/${productId}/${item.status}/${stockId}`] = null;
    deletedIds.push(stockId);

    if (item.status === "AVAILABLE") availableRemoved++;
    if (item.status === "DISABLED") disabledRemoved++;
  }

  if (deletedIds.length > 0) {
    const currentStats = (await getData<ProductStats>(
      `productStats/${productId}`
    )) || {
      available: 0,
      reserved: 0,
      sold: 0,
      disabled: 0,
      updatedAt: Date.now(),
    };

    const now = Date.now();
    const newStats: ProductStats = {
      ...currentStats,
      available: Math.max(0, (currentStats.available || 0) - availableRemoved),
      disabled: Math.max(0, (currentStats.disabled || 0) - disabledRemoved),
      updatedAt: now,
    };

    updates[`productStats/${productId}`] = newStats;
    await updatePaths(updates);

    await logAudit("INVENTORY_BULK_DELETE", actor, `product:${productId}`, {
      deletedCount: deletedIds.length,
      stockIds: deletedIds,
    });
  }

  return { deletedCount: deletedIds.length };
}
