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

  // Format message text
  const formattedText =
    `📢 <b>${title}</b>\n\n` +
    `${message}\n\n` +
    `<i>Pesan resmi dari Administrator Toko.</i>`;

  // Format optional CTA button
  let keyboard: InlineKeyboard | undefined;
  if (buttonText && buttonUrl) {
    keyboard = new InlineKeyboard().url(buttonText, buttonUrl);
  }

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
