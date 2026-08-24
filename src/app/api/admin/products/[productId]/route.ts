import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getProductById, updateProduct } from "@/lib/services/productService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    productId: string;
  };
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const product = await getProductById(params.productId);
    if (!product) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan" },
        { status: 404 }
      );
    }
    return NextResponse.json({ product });
  } catch (error) {
    console.error("[ADMIN_PRODUCT_GET_BY_ID_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil data produk" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const updated = await updateProduct(
      params.productId,
      body,
      `admin:${admin.email}`
    );
    return NextResponse.json({ success: true, product: updated });
  } catch (error) {
    console.error("[ADMIN_PRODUCT_UPDATE_ERROR]", error);
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal memperbarui produk" },
      { status: 500 }
    );
  }
}
