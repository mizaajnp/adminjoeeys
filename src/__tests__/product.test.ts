import { describe, it, expect } from "vitest";
import {
  generateSlug,
  CreateProductInputSchema,
} from "@/lib/services/productService";

describe("Product Service & Schemas", () => {
  it("generates correct clean URL slugs", () => {
    expect(generateSlug("Netflix Premium 1 Bulan")).toBe("netflix-premium-1-bulan");
    expect(generateSlug("  Akun GPT Plus (30 Hari)! ")).toBe("akun-gpt-plus-30-hari");
  });

  it("validates product inputs correctly", () => {
    const valid = {
      name: "Akun GPT Plus",
      price: 50000,
      type: "LICENSE_KEY",
      active: true,
    };

    const parsed = CreateProductInputSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid price <= 0 or floating point", () => {
    const invalidPrice = {
      name: "Akun GPT Plus",
      price: 0,
      type: "LICENSE_KEY",
    };
    expect(CreateProductInputSchema.safeParse(invalidPrice).success).toBe(false);

    const floatPrice = {
      name: "Akun GPT Plus",
      price: 4999.5,
      type: "LICENSE_KEY",
    };
    expect(CreateProductInputSchema.safeParse(floatPrice).success).toBe(false);
  });

  it("rejects empty product name", () => {
    const emptyName = {
      name: "",
      price: 10000,
      type: "TEXT",
    };
    expect(CreateProductInputSchema.safeParse(emptyName).success).toBe(false);
  });
});
