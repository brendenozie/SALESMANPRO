/**
 * lib/notifications/channels/whatsappChannel.ts
 *
 * WhatsApp Cloud API delivery adapter for the SalesmanPro Notification Engine.
 * Resolves tenant WhatsAppAccount credentials (with platform env fallback),
 * normalizes recipient phone numbers, sends via MetaWhatsAppClient, and
 * records durable NotificationDeliveryAttempt rows.
 */

import prisma from "@/server/db/prismadb";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import {
  decryptWhatsAppAccessToken,
  looksLikePlaceholderSecret,
} from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { NotificationSeverity } from "../types";

export interface WhatsAppDispatchOptions {
  notificationId: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  companyId?: string | null;
  actionUrl?: string | null;
  metadata?: Record<string, any> | null;
  recipientUserIds: string[];
}

async function resolveWhatsAppClient(
  companyId?: string | null
): Promise<MetaWhatsAppClient | null> {
  if (companyId && /^[0-9a-fA-F]{24}$/.test(companyId)) {
    const account = await prisma.whatsAppAccount.findFirst({
      where: { companyId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: {
        phoneNumberId: true,
        accessTokenEncrypted: true,
        accessTokenIv: true,
        accessTokenTag: true,
      },
    });
    if (account?.phoneNumberId) {
      const token = decryptWhatsAppAccessToken(account);
      if (token && !looksLikePlaceholderSecret(token)) {
        return new MetaWhatsAppClient({
          accessToken: token,
          phoneNumberId: account.phoneNumberId,
        });
      }
    }
  }

  const envToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  if (envToken && envPhoneId && !looksLikePlaceholderSecret(envToken)) {
    return new MetaWhatsAppClient({
      accessToken: envToken,
      phoneNumberId: envPhoneId,
    });
  }

  return null;
}

export class WhatsAppChannelAdapter {
  public static async dispatch(options: WhatsAppDispatchOptions): Promise<void> {
    const {
      notificationId,
      title,
      message,
      companyId,
      actionUrl,
      metadata,
      recipientUserIds,
    } = options;

    if (!recipientUserIds || recipientUserIds.length === 0) return;

    const client = await resolveWhatsAppClient(companyId);
    if (!client) {
      return;
    }

    const users = await prisma.user.findMany({
      where: {
        id: { in: recipientUserIds },
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
      },
    });

    const fullActionUrl = actionUrl
      ? actionUrl.startsWith("http")
        ? actionUrl
        : `https://ghuba.shop${actionUrl.startsWith("/") ? "" : "/"}${actionUrl}`
      : "";

    for (const user of users) {
      const normalizedPhone = normalizePhoneNumber(user.phone || "");
      if (!normalizedPhone) continue;

      const lines = [
        `*${title}*`,
        "",
        message,
        ...(metadata?.awardCode ? ["", `Award Code: *${metadata.awardCode}*`] : []),
        ...(fullActionUrl ? ["", `Open: ${fullActionUrl}`] : []),
      ];

      try {
        await client.sendTextMessage({
          to: normalizedPhone,
          body: lines.join("\n"),
          previewUrl: Boolean(fullActionUrl),
        });

        await (prisma as any).notificationDeliveryAttempt.create({
          data: {
            notificationId,
            channel: "WHATSAPP",
            recipientId: user.id,
            destination: normalizedPhone,
            status: "SENT",
            attempts: 1,
            sentAt: new Date(),
          },
        });
      } catch (err: any) {
        console.error(
          `[WhatsAppChannelAdapter] Failed to send WhatsApp to ${normalizedPhone}:`,
          err?.message || err
        );
        await (prisma as any).notificationDeliveryAttempt.create({
          data: {
            notificationId,
            channel: "WHATSAPP",
            recipientId: user.id,
            destination: normalizedPhone,
            status: "FAILED",
            error: err?.message || "WhatsApp delivery failed",
            attempts: 1,
          },
        });
      }
    }
  }
}
