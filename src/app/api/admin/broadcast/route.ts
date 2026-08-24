import { NextRequest, NextResponse } from "next/server";
import { getVerifiedAdmin } from "@/lib/auth";
import { getData } from "@/lib/firebase/rtdb";
import { getAllProducts } from "@/lib/services/productService";
import {
  sendBroadcastNotification,
  getBroadcastHistory,
} from "@/lib/services/broadcastService";
import type { TelegramUser } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [history, usersMap, products] = await Promise.all([
      getBroadcastHistory(),
      getData<Record<string, TelegramUser>>("users"),
      getAllProducts(),
    ]);

    const totalUsers = usersMap ? Object.keys(usersMap).length : 0;
    const botUsername = process.env.BOT_USERNAME || "j0eeys_bot";

    return NextResponse.json({
      history,
      totalUsers,
      botUsername,
      products: products.filter((p) => p.active),
    });
  } catch (error) {
    console.error("[ADMIN_BROADCAST_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Gagal mengambil riwayat broadcast" },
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
    const body = await request.json().catch(() => ({}));
    const {
      targetType = "ALL",
      targetUserId,
      title,
      message,
      buttonText,
      buttonUrl,
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json(
        { error: "Judul notifikasi wajib diisi" },
        { status: 400 }
      );
    }

    if (!message || !message.trim()) {
      return NextResponse.json(
        { error: "Isi pesan notifikasi wajib diisi" },
        { status: 400 }
      );
    }

    if (targetType === "SPECIFIC" && (!targetUserId || !targetUserId.trim())) {
      return NextResponse.json(
        { error: "Telegram User ID tujuan wajib diisi untuk target spesifik" },
        { status: 400 }
      );
    }

    const record = await sendBroadcastNotification({
      targetType,
      targetUserId,
      title: title.trim(),
      message: message.trim(),
      buttonText: buttonText?.trim() || undefined,
      buttonUrl: buttonUrl?.trim() || undefined,
      actor: admin.email,
    });

    return NextResponse.json({
      success: true,
      message: `Notifikasi berhasil dikirim ke ${record.sentCount} pengguna (${record.failedCount} gagal).`,
      record,
    });
  } catch (error: unknown) {
    console.error("[ADMIN_BROADCAST_POST_ERROR]", error);
    const msg = error instanceof Error ? error.message : "Gagal mengirim notifikasi";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
