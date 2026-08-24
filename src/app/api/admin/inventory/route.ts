import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import {
  getInventoryList,
  parseBulkText,
  previewBulkImport,
  commitBulkImport,
  deleteInventoryItem,
  deleteBulkInventoryItems,
} from "@/lib/services/inventoryService";
import type { InventoryStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId");
  const status = searchParams.get("status") as InventoryStatus | null;

  if (!productId) {
    return NextResponse.json(
      { error: "productId parameter is required" },
      { status: 400 }
    );
  }

  try {
    const items = await getInventoryList(productId, status || undefined);
    return NextResponse.json({ items });
  } catch (error) {
    console.error("[ADMIN_INVENTORY_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar stok" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { productId, rawText, previewOnly } = body;

    if (!productId || !rawText) {
      return NextResponse.json(
        { error: "productId dan rawText wajib diisi" },
        { status: 400 }
      );
    }

    const parsedLines = parseBulkText(rawText);

    if (parsedLines.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris teks yang valid untuk dimasukkan" },
        { status: 400 }
      );
    }

    if (previewOnly) {
      const preview = await previewBulkImport(productId, parsedLines);
      return NextResponse.json({ preview });
    }

    const result = await commitBulkImport(
      productId,
      parsedLines,
      `admin:${admin.email}`
    );

    return NextResponse.json({ success: true, result }, { status: 201 });
  } catch (error) {
    console.error("[ADMIN_INVENTORY_IMPORT_ERROR]", error);
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal memproses import stok" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { productId, stockId, stockIds } = body;

    if (!productId) {
      return NextResponse.json(
        { error: "productId wajib diisi" },
        { status: 400 }
      );
    }

    if (stockIds && Array.isArray(stockIds) && stockIds.length > 0) {
      const result = await deleteBulkInventoryItems(
        productId,
        stockIds,
        `admin:${admin.email}`
      );
      return NextResponse.json({
        success: true,
        message: `Berhasil menghapus ${result.deletedCount} item stok.`,
        deletedCount: result.deletedCount,
      });
    }

    if (stockId) {
      await deleteInventoryItem(productId, stockId, `admin:${admin.email}`);
      return NextResponse.json({
        success: true,
        message: "Item stok berhasil dihapus.",
      });
    }

    return NextResponse.json(
      { error: "stockId atau stockIds wajib diisi" },
      { status: 400 }
    );
  } catch (error: unknown) {
    console.error("[ADMIN_INVENTORY_DELETE_ERROR]", error);
    const message = error instanceof Error ? error.message : "Gagal menghapus item stok";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
