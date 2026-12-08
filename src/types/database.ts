import { z } from "zod";

// --- Product Enums & Types ---
export const ProductTypeSchema = z.enum(["LICENSE_KEY", "TEXT", "TELEGRAM_FILE"]);
export type ProductType = z.infer<typeof ProductTypeSchema>;

export interface StoreConfig {
  name: string;
  supportUsername: string;
  currency: string;
  timezone: string;
}

export interface AdminUser {
  email: string;
  role: "OWNER";
  active: boolean;
  createdAt: number;
}

export interface TelegramUser {
  telegramUserId: string;
  username?: string | null;
  firstName?: string | null;
  createdAt: number;
  lastSeenAt: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number; // Integer in IDR (rupiah)
  type: ProductType;
  active: boolean;
  telegramFileId?: string | null;
  textPayload?: string | null;
  canvaInviteUrl?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ProductStats {
  available: number;
  reserved: number;
  sold: number;
  disabled: number;
  updatedAt: number;
}

// --- Inventory Enums & Types ---
export const InventoryStatusSchema = z.enum([
  "AVAILABLE",
  "RESERVED",
  "SOLD",
  "DISABLED",
]);
export type InventoryStatus = z.infer<typeof InventoryStatusSchema>;

export interface InventoryItem {
  id: string;
  productId: string;
  payload: string; // The secret account / license key string
  payloadHash: string; // SHA-256 hash for deduplication
  status: InventoryStatus;
  orderId?: string | null;
  reservedAt?: number | null;
  soldAt?: number | null;
  disabledAt?: number | null;
  importBatchId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface InventoryImport {
  id: string;
  productId: string;
  adminEmail: string;
  totalInserted: number;
  totalDuplicates: number;
  createdAt: number;
}

// --- Order Enums & Types ---
export const OrderStatusSchema = z.enum([
  "CREATED",
  "PAYMENT_PENDING",
  "PAID",
  "FULFILLING",
  "COMPLETED",
  "PAYMENT_EXPIRED",
  "CANCELLED",
  "MANUAL_REVIEW",
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export interface Order {
  orderId: string; // TG-YYYYMMDD + 128-bit random ID (legacy orders have 6 characters)
  telegramUserId: string;
  source?: "TELEGRAM" | "WEB";
  customerContact?: string | null;
  customerEmail?: string | null;
  webAccessTokenHash?: string | null;
  productId: string;
  productNameSnapshot: string;
  productTypeSnapshot: ProductType;
  priceSnapshot: number;
  quantity?: number; // Jumlah unit yang dipesan (default 1)
  amount: number;
  status: OrderStatus;
  totalAmount?: number; // Exact QRISGate payable amount, including the unique code
  stockId?: string | null;
  stockIds?: string[]; // Array of reserved stock IDs for LICENSE_KEY
  paymentId?: string | null;
  paymentMethod?: "QRIS" | "BANK_TRANSFER" | "ANY";
  createdAt: number;
  expiresAt: number;
  paidAt?: number | null;
  completedAt?: number | null;
  telegramMessageId?: number | null;
}

// --- Payment Enums & Types ---
export const PaymentStatusSchema = z.enum([
  "PENDING",
  "PAID",
  "EXPIRED",
  "CANCELLED",
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export interface PaymentRecord {
  paymentId: string;
  orderId: string;
  provider: "QRISGATE";
  providerOrderId: string;
  amount: number;
  externalOrderId?: string;
  totalAmount?: number;
  uniqueCode?: number;
  checkoutUrl?: string;
  paidAt?: number | null;
  nextCheckAt?: number;
  pollUntil?: number;
  pollingStoppedAt?: number | null;
  checkFailures?: number;
  lastManualCheckAt?: number | null;
  status: PaymentStatus;
  qrisPayload?: string | null;
  paymentMethod?: "QRIS" | "BANK_TRANSFER" | "ANY";
  expiresAt: number;
  createdAt: number;
  updatedAt: number;
}

// --- Fulfillment Enums & Types ---
export const FulfillmentStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "SENT",
  "FAILED",
  "MANUAL_REVIEW",
]);
export type FulfillmentStatus = z.infer<typeof FulfillmentStatusSchema>;

export interface FulfillmentRecord {
  orderId: string;
  telegramUserId: string;
  productId: string;
  productType: ProductType;
  stockId?: string | null;
  stockIds?: string[];
  status: FulfillmentStatus;
  deliveredPayload?: string | null;
  claimUrl?: string | null;
  telegramMessageId?: number | null;
  error?: string | null;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  deliveredAt?: number | null;
}

export interface InviteClaimRecord {
  tokenHash: string;
  orderId: string;
  productId: string;
  productName: string;
  customerEmail: string | null;
  maxUses: number;
  usedCount: number;
  targetUrl: string;
  createdAt: number;
  expiresAt: number;
  lastClaimedAt?: number | null;
  claimedByEmails?: string[];
}

// --- Audit Log ---
export interface AuditLog {
  id: string;
  action: string;
  actor: string; // e.g. "admin:email" or "system"
  target: string;
  details?: Record<string, unknown> | null;
  createdAt: number;
}
