import type { OrderStatus } from "@/types/database";

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["PAYMENT_PENDING", "CANCELLED"],
  PAYMENT_PENDING: ["PAID", "PAYMENT_EXPIRED", "CANCELLED", "MANUAL_REVIEW"],
  PAID: ["FULFILLING", "MANUAL_REVIEW"],
  FULFILLING: ["COMPLETED", "MANUAL_REVIEW"],
  COMPLETED: [],
  PAYMENT_EXPIRED: [],
  CANCELLED: [],
  MANUAL_REVIEW: ["PAID", "FULFILLING", "COMPLETED", "CANCELLED"],
};

export function canTransitionOrder(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus
): boolean {
  if (currentStatus === targetStatus) return true;
  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  return allowed ? allowed.includes(targetStatus) : false;
}

export function validateOrderTransition(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus
): void {
  if (!canTransitionOrder(currentStatus, targetStatus)) {
    throw new Error(
      `Illegal order status transition from ${currentStatus} to ${targetStatus}`
    );
  }
}
