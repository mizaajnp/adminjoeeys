import { describe, it, expect } from "vitest";
import { generateOrderId } from "@/lib/services/orderService";
import {
  canTransitionOrder,
  validateOrderTransition,
} from "@/lib/state/orderStateMachine";

describe("Order Service & State Machine", () => {
  it("generates an external Order ID with a 128-bit random suffix", () => {
    const fixedDate = new Date(2026, 7, 24); // Aug 24, 2026
    const orderId = generateOrderId(fixedDate);

    expect(orderId).toMatch(/^TG-20260824-[A-F0-9]{32}$/);
  });

  it("validates allowed order status transitions correctly", () => {
    expect(canTransitionOrder("CREATED", "PAYMENT_PENDING")).toBe(true);
    expect(canTransitionOrder("PAYMENT_PENDING", "PAID")).toBe(true);
    expect(canTransitionOrder("PAID", "FULFILLING")).toBe(true);
    expect(canTransitionOrder("FULFILLING", "COMPLETED")).toBe(true);
    expect(canTransitionOrder("PAYMENT_PENDING", "PAYMENT_EXPIRED")).toBe(true);
    expect(canTransitionOrder("PAYMENT_PENDING", "CANCELLED")).toBe(true);
  });

  it("blocks illegal status transitions", () => {
    expect(canTransitionOrder("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransitionOrder("PAYMENT_EXPIRED", "PAID")).toBe(false);
    expect(canTransitionOrder("CREATED", "COMPLETED")).toBe(false);

    expect(() =>
      validateOrderTransition("COMPLETED", "CANCELLED")
    ).toThrowError(/Illegal order status transition/);
  });
});
