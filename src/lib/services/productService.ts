import { z } from "zod";
import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { extractCanvaInviteUrl } from "@/lib/store/canvaInvite";
import {
  ProductTypeSchema,
  type Product,
  type ProductStats,
  type ProductType,
} from "@/types/database";

export const CreateProductInputSchema = z.object({
  name: z.string().min(1, "Nama produk tidak boleh kosong").max(100),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().default(""),
  price: z.number().int().min(1, "Harga minimal Rp1"),
  type: ProductTypeSchema,
  active: z.boolean().default(true),
  telegramFileId: z.string().nullable().optional(),
  textPayload: z.string().nullable().optional(),
  canvaInviteUrl: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine((val) => val === null || extractCanvaInviteUrl(val) !== null, {
      message:
        "Link undangan Canva harus berupa URL valid (https://www.canva.com/brand/join?token=...)",
    }),
});

export type CreateProductInput = z.infer<typeof CreateProductInputSchema>;

export const UpdateProductInputSchema = CreateProductInputSchema.partial();
export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>;

export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface ProductWithStats extends Product {
  stats: ProductStats;
}

export async function getAllProducts(): Promise<ProductWithStats[]> {
  const [productsMap, statsMap] = await Promise.all([
    getData<Record<string, Product>>("products"),
    getData<Record<string, ProductStats>>("productStats"),
  ]);

  if (!productsMap) return [];

  const defaultStats: ProductStats = {
    available: 0,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: Date.now(),
  };

  return Object.values(productsMap).map((prod) => ({
    ...prod,
    stats: statsMap?.[prod.id] || defaultStats,
  }));
}

export async function getProductById(id: string): Promise<ProductWithStats | null> {
  const [product, stats] = await Promise.all([
    getData<Product>(`products/${id}`),
    getData<ProductStats>(`productStats/${id}`),
  ]);

  if (!product) return null;

  return {
    ...product,
    stats: stats || {
      available: 0,
      reserved: 0,
      sold: 0,
      disabled: 0,
      updatedAt: Date.now(),
    },
  };
}

export async function createProduct(
  input: CreateProductInput,
  actor: string
): Promise<Product> {
  const validated = CreateProductInputSchema.parse(input);
  const now = Date.now();
  const slug = validated.slug || generateSlug(validated.name);
  const productId = slug || `prod_${now}`;

  // Additional type-specific validation
  if (validated.type === "TELEGRAM_FILE" && !validated.telegramFileId) {
    // Allowed to create placeholder, but flag if required
  }
  if (validated.type === "TEXT" && !validated.textPayload) {
    // Allowed to create placeholder
  }

  const newProduct: Product = {
    id: productId,
    name: validated.name,
    slug,
    description: validated.description || "",
    price: validated.price,
    type: validated.type,
    active: validated.active ?? true,
    telegramFileId: validated.telegramFileId || null,
    textPayload: validated.textPayload || null,
    canvaInviteUrl: validated.canvaInviteUrl || null,
    createdAt: now,
    updatedAt: now,
  };

  const initialStats: ProductStats = {
    available: 0,
    reserved: 0,
    sold: 0,
    disabled: 0,
    updatedAt: now,
  };

  await updatePaths({
    [`products/${productId}`]: newProduct,
    [`productStats/${productId}`]: initialStats,
  });

  await logAudit("PRODUCT_CREATE", actor, `product:${productId}`, {
    name: newProduct.name,
    price: newProduct.price,
    type: newProduct.type,
  });

  return newProduct;
}

export async function updateProduct(
  productId: string,
  input: UpdateProductInput,
  actor: string
): Promise<Product> {
  const existing = await getData<Product>(`products/${productId}`);
  if (!existing) {
    throw new Error(`Product ${productId} tidak ditemukan`);
  }

  const validated = UpdateProductInputSchema.parse(input);
  const now = Date.now();

  const updatedProduct: Product = {
    ...existing,
    ...(validated.name !== undefined ? { name: validated.name } : {}),
    ...(validated.description !== undefined ? { description: validated.description } : {}),
    ...(validated.price !== undefined ? { price: validated.price } : {}),
    ...(validated.type !== undefined ? { type: validated.type } : {}),
    ...(validated.active !== undefined ? { active: validated.active } : {}),
    ...(validated.telegramFileId !== undefined ? { telegramFileId: validated.telegramFileId } : {}),
    ...(validated.textPayload !== undefined ? { textPayload: validated.textPayload } : {}),
    ...(validated.canvaInviteUrl !== undefined ? { canvaInviteUrl: validated.canvaInviteUrl || null } : {}),
    updatedAt: now,
  };

  await updatePaths({
    [`products/${productId}`]: updatedProduct,
  });

  await logAudit("PRODUCT_UPDATE", actor, `product:${productId}`, {
    changes: validated,
  });

  return updatedProduct;
}
