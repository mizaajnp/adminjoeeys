import {
  getData,
  updatePaths,
  runTransaction,
  logAudit,
} from "@/lib/firebase/rtdb";
import { randomBytes } from "crypto";
import { validateOrderTransition } from "@/lib/state/orderStateMachine";
import { isCanvaInviteProduct } from "@/lib/store/canvaInvite";
import type {
  Product,
  ProductStats,
  Order,
  OrderStatus,
  InventoryItem,
} from "@/types/database";

export const ORDER_EXPIRY_DURATION_MS = 15 * 60 * 1000; // 15 Minutes

/**
 * Generates a collision-resistant external order ID using 128 random bits.
 */
export function generateOrderId(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = randomBytes(16).toString("hex").toUpperCase();
  return `TG-${yyyy}${mm}${dd}-${rand}`;
}

/**
 * Atomically reserves available stock items for a given order using RTDB Transaction.
 */
export async function reserveStockForOrder(
  productId: string,
  orderId: string,
  quantity: number = 1
): Promise<string[]> {
  const targetQty = Math.max(1, Math.floor(quantity || 1));
  const availableIndex =
    (await getData<Record<string, boolean>>(
      `inventoryByStatus/${productId}/AVAILABLE`
    )) || {};

  const candidateStockIds = Object.keys(availableIndex);

  if (candidateStockIds.length < targetQty) {
    throw new Error("STOK_HABIS");
  }

  const now = Date.now();
  const reservedStockIds: string[] = [];

  for (const stockId of candidateStockIds) {
    if (reservedStockIds.length >= targetQty) break;

    const txResult = await runTransaction<InventoryItem>(
      `inventory/${productId}/${stockId}`,
      (current) => {
        if (current === null) return current;
        if (current.status !== "AVAILABLE") return;

        return {
          ...current,
          status: "RESERVED",
          orderId,
          reservedAt: now,
          updatedAt: now,
        };
      }
    );

    if (
      txResult.committed &&
      txResult.snapshot &&
      txResult.snapshot.status === "RESERVED"
    ) {
      reservedStockIds.push(stockId);
    }
  }

  if (reservedStockIds.length < targetQty) {
    // Rollback any partially reserved stocks if we couldn't fulfill the full quantity
    for (const rollId of reservedStockIds) {
      await runTransaction<InventoryItem>(
        `inventory/${productId}/${rollId}`,
        (current) => {
          if (!current || current.status !== "RESERVED" || current.orderId !== orderId) return;
          return {
            ...current,
            status: "AVAILABLE",
            orderId: null,
            reservedAt: null,
            updatedAt: now,
          };
        }
      );
    }
    throw new Error("STOK_HABIS");
  }

  // Atomic index updates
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
    available: Math.max(0, (currentStats.available || 0) - targetQty),
    reserved: (currentStats.reserved || 0) + targetQty,
    updatedAt: now,
  };

  const pathUpdates: Record<string, unknown> = {
    [`productStats/${productId}`]: newStats,
  };

  for (const sId of reservedStockIds) {
    pathUpdates[`inventoryByStatus/${productId}/AVAILABLE/${sId}`] = null;
    pathUpdates[`inventoryByStatus/${productId}/RESERVED/${sId}`] = true;
  }

  await updatePaths(pathUpdates);

  return reservedStockIds;
}

/**
 * Releases reserved stock items back to AVAILABLE (e.g. when payment expires or cancels).
 */
export async function releaseStockReservation(
  productId: string,
  stockIds: string | string[],
  targetOrderId: string
): Promise<boolean> {
  const stockList = Array.isArray(stockIds) ? stockIds : [stockIds];
  if (stockList.length === 0) return false;

  const now = Date.now();
  let releasedCount = 0;
  const pathUpdates: Record<string, unknown> = {};

  for (const stockId of stockList) {
    const txResult = await runTransaction<InventoryItem>(
      `inventory/${productId}/${stockId}`,
      (current) => {
        if (current === null) return current;
        // Do not release if already SOLD
        if (current.status !== "RESERVED") return;
        if (current.orderId !== targetOrderId) return;

        return {
          ...current,
          status: "AVAILABLE",
          orderId: null,
          reservedAt: null,
          updatedAt: now,
        };
      }
    );

    if (
      txResult.committed &&
      txResult.snapshot &&
      txResult.snapshot.status === "AVAILABLE"
    ) {
      releasedCount++;
      pathUpdates[`inventoryByStatus/${productId}/RESERVED/${stockId}`] = null;
      pathUpdates[`inventoryByStatus/${productId}/AVAILABLE/${stockId}`] = true;
    }
  }

  if (releasedCount > 0) {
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
      available: (currentStats.available || 0) + releasedCount,
      reserved: Math.max(0, (currentStats.reserved || 0) - releasedCount),
      updatedAt: now,
    };

    pathUpdates[`productStats/${productId}`] = newStats;
    await updatePaths(pathUpdates);
    return true;
  }

  return false;
}

/**
 * Creates an order, locks inventory if LICENSE_KEY, and creates indexes.
 */
export async function createOrder(
  telegramUserId: string,
  productId: string,
  quantity: number = 1,
  metadata?: {
    source?: "TELEGRAM" | "WEB";
    customerContact?: string | null;
    customerEmail?: string | null;
    webAccessTokenHash?: string | null;
  }
): Promise<Order> {
  const product = await getData<Product>(`products/${productId}`);
  if (!product || !product.active) {
    throw new Error("Produk tidak tersedia");
  }

  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new Error("Jumlah pesanan harus integer antara 1 dan 100");
  }
  const qty = quantity;
  const totalAmount = product.price * qty;
  if (!Number.isSafeInteger(product.price) || product.price < 1 || !Number.isSafeInteger(totalAmount)) {
    throw new Error("Harga produk harus integer Rupiah yang valid");
  }

  const now = Date.now();
  const orderId = generateOrderId(new Date(now));
  const expiresAt = now + ORDER_EXPIRY_DURATION_MS;

  let stockIds: string[] = [];
  if (product.type === "LICENSE_KEY" && !isCanvaInviteProduct(product)) {
    stockIds = await reserveStockForOrder(productId, orderId, qty);
  }

  const newOrder: Order = {
    orderId,
    telegramUserId,
    ...(metadata?.source ? { source: metadata.source } : {}),
    ...(metadata?.customerContact ? { customerContact: metadata.customerContact } : {}),
    ...(metadata?.customerEmail ? { customerEmail: metadata.customerEmail } : {}),
    ...(metadata?.webAccessTokenHash ? { webAccessTokenHash: metadata.webAccessTokenHash } : {}),
    productId: product.id,
    productNameSnapshot: product.name,
    productTypeSnapshot: product.type,
    priceSnapshot: product.price,
    quantity: qty,
    amount: totalAmount,
    status: "PAYMENT_PENDING",
    stockId: stockIds[0] || null,
    stockIds: stockIds.length > 0 ? stockIds : undefined,
    paymentId: null,
    createdAt: now,
    expiresAt,
    paidAt: null,
    completedAt: null,
  };

  const updates: Record<string, unknown> = {
    [`orders/${orderId}`]: newOrder,
    [`ordersByUser/${telegramUserId}/${orderId}`]: {
      createdAt: now,
      status: "PAYMENT_PENDING",
    },
    [`ordersByStatus/PAYMENT_PENDING/${orderId}`]: true,
  };

  await updatePaths(updates);

  await logAudit("ORDER_CREATE", `user:${telegramUserId}`, `order:${orderId}`, {
    productId: product.id,
    quantity: qty,
    amount: totalAmount,
    stockIds,
  });

  return newOrder;
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  return getData<Order>(`orders/${orderId}`);
}

/**
 * Updates order status with strict state machine validation and index maintenance.
 */
export async function setOrderStatus(
  orderId: string,
  targetStatus: OrderStatus,
  metadata?: Partial<Order>
): Promise<Order> {
  const order = await getOrderById(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} tidak ditemukan`);
  }

  validateOrderTransition(order.status, targetStatus);

  const now = Date.now();
  const oldStatus = order.status;

  const updatedOrder: Order = {
    ...order,
    ...metadata,
    status: targetStatus,
    paidAt: targetStatus === "PAID" ? order.paidAt || metadata?.paidAt || now : order.paidAt,
    completedAt:
      targetStatus === "COMPLETED" ? order.completedAt || now : order.completedAt,
  };

  const updates: Record<string, unknown> = {
    [`orders/${orderId}`]: updatedOrder,
    [`ordersByUser/${order.telegramUserId}/${orderId}/status`]: targetStatus,
    [`ordersByStatus/${oldStatus}/${orderId}`]: null,
    [`ordersByStatus/${targetStatus}/${orderId}`]: true,
  };

  await updatePaths(updates);

  // If order is expiring or cancelled and holds reserved stocks, release all stocks
  if (
    (targetStatus === "PAYMENT_EXPIRED" || targetStatus === "CANCELLED") &&
    (order.stockIds || order.stockId)
  ) {
    const listToRelease = order.stockIds || (order.stockId ? [order.stockId] : []);
    await releaseStockReservation(order.productId, listToRelease, orderId);
  }

  await logAudit("ORDER_STATUS_UPDATE", "system", `order:${orderId}`, {
    from: oldStatus,
    to: targetStatus,
  });

  return updatedOrder;
}
