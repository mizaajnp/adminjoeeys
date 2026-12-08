import { bot } from "@/lib/telegram/bot";
import { getData, updatePaths, logAudit } from "@/lib/firebase/rtdb";
import { InlineKeyboard } from "grammy";
import type { TelegramUser } from "@/types/database";

export interface BroadcastOptions {
  targetType: "ALL" | "SPECIFIC";
  targetUserId?: string;
  title: string;
  message: string;
  buttonText?: string;
  buttonUrl?: string;
  actor: string;
}

export interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  targetType: "ALL" | "SPECIFIC";
  targetUserId?: string | null;
  buttonText?: string | null;
  buttonUrl?: string | null;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  adminEmail: string;
  createdAt: number;
}

/**
 * Sends a notification message via Telegram Bot to all users or a specific user.
 */
export async function sendBroadcastNotification(
  options: BroadcastOptions
): Promise<BroadcastRecord> {
  const {
    targetType,
    targetUserId,
    title,
    message,
    buttonText,
    buttonUrl,
    actor,
  } = options;

  let recipientIds: string[] = [];

  if (targetType === "SPECIFIC" && targetUserId) {
    recipientIds = [targetUserId.trim()];
  } else {
    const usersMap =
      (await getData<Record<string, TelegramUser>>("users")) || {};
    recipientIds = Object.keys(usersMap);
  }

  if (recipientIds.length === 0) {
    throw new Error("Tidak ada penerima notifikasi yang ditemukan");
  }

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Format optional CTA button first so invalid URLs abort before sending
  let keyboard: InlineKeyboard | undefined;
  if (buttonText && buttonUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(buttonUrl);
    } catch {
      throw new Error("URL tombol CTA tidak valid");
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("URL tombol CTA harus menggunakan http:// atau https://");
    }
    keyboard = new InlineKeyboard().url(buttonText, parsedUrl.toString());
  }

  // Format message text
  const formattedText =
    `📢 <b>${escapeHtml(title)}</b>\n\n` +
    `${escapeHtml(message)}\n\n` +
    `<i>Pesan resmi dari Administrator Toko.</i>`;

  let sentCount = 0;
  let failedCount = 0;

  for (const userId of recipientIds) {
    try {
      await bot.api.sendMessage(userId, formattedText, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });
      sentCount++;
    } catch (sendErr) {
      console.warn(`[BROADCAST_SEND_FAILED] User ${userId}:`, sendErr);
      failedCount++;
    }

    // Small throttling delay to avoid Telegram broadcast rate limits (30 ms)
    if (recipientIds.length > 1) {
      await new Promise((r) => setTimeout(r, 35));
    }
  }

  const now = Date.now();
  const broadcastId = `bc_${now}_${Math.random().toString(36).slice(2, 6)}`;

  const record: BroadcastRecord = {
    id: broadcastId,
    title,
    message,
    targetType,
    targetUserId: targetUserId || null,
    buttonText: buttonText || null,
    buttonUrl: buttonUrl || null,
    totalRecipients: recipientIds.length,
    sentCount,
    failedCount,
    adminEmail: actor,
    createdAt: now,
  };

  await updatePaths({
    [`broadcasts/${broadcastId}`]: record,
  });

  await logAudit("NOTIFICATION_BROADCAST", actor, `broadcast:${broadcastId}`, {
    title,
    targetType,
    totalRecipients: recipientIds.length,
    sentCount,
    failedCount,
  });

  return record;
}

/**
 * Fetches all past broadcast records.
 */
export async function getBroadcastHistory(): Promise<BroadcastRecord[]> {
  const recordsMap =
    (await getData<Record<string, BroadcastRecord>>("broadcasts")) || {};
  const records = Object.values(recordsMap);
  records.sort((a, b) => b.createdAt - a.createdAt);
  return records;
}
