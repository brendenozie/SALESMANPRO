/**
 * app/api/admin/outreach/settings/route.ts
 *
 * Multi-Channel Communication Settings & Provider Health Inspection API.
 * Aggregates status across Email, WhatsApp Business, and SMS gateways,
 * supports encrypted SMS credential updates and test pings.
 */

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { encrypt } from "@/lib/crypto";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { OutreachChannel } from "@/lib/outreach/types";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const companyId = auth.companyId;

    // 1. Fetch Email configuration
    const emailConfig = await prisma.emailConfiguration.findFirst({
      where: { companyId, scope: "STORE" },
    });

    // 2. Fetch WhatsApp account
    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: { companyId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        phoneNumber: true,
        displayName: true,
        status: true,
        isActive: true,
        lastWebhookAt: true,
      },
    });

    // 3. Fetch SMS configuration
    const smsConfig = await prisma.smsConfiguration.findFirst({
      where: { companyId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return formatResponse(
      true,
      {
        email: {
          configured: Boolean(emailConfig),
          provider: emailConfig?.provider || process.env.DEFAULT_EMAIL_PROVIDER || "SMTP (Platform Default)",
          fromEmail: emailConfig?.fromEmail || process.env.SMTP_USER || "Default Sender",
          verified: emailConfig?.verified || true,
          scope: emailConfig?.scope || "STORE",
        },
        whatsapp: {
          connected: Boolean(whatsappAccount),
          phoneNumber: whatsappAccount?.phoneNumber || process.env.WHATSAPP_PHONE_NUMBER || "Not Connected",
          displayName: whatsappAccount?.displayName || auth.companyName,
          status: whatsappAccount?.status || (process.env.WHATSAPP_ACCESS_TOKEN ? "PLATFORM_CONNECTED" : "NOT_CONFIGURED"),
          lastActive: whatsappAccount?.lastWebhookAt || null,
        },
        sms: {
          configured: Boolean(smsConfig),
          provider: smsConfig?.provider || "TEXTSMS",
          senderId: smsConfig?.senderId || process.env.SMS_SENDER_ID || "TEXTSMS",
          partnerId: smsConfig?.partnerId || (process.env.SMS_PARTNER_ID ? "***" : null),
          hasApiKey: Boolean(smsConfig?.apiKeyEncrypted) || Boolean(process.env.SMS_API_KEY),
          isActive: smsConfig?.isActive ?? true,
        },
      },
      "Communication settings retrieved successfully",
      200
    );
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to retrieve communication settings", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json().catch(() => ({}));
    const { action, provider = "TEXTSMS", senderId, partnerId, apiKey, testRecipient, testChannel } = body;

    // Handle Test Ping Dispatch
    if (action === "test_ping") {
      if (!testRecipient || !testChannel) {
        return formatResponse(false, null, "testRecipient and testChannel are required for test ping", 400);
      }

      const result = await CommunicationService.sendDirectMessage({
        companyId: auth.companyId,
        recipient: testRecipient.trim(),
        recipientName: "Test Recipient",
        channel: testChannel as OutreachChannel,
        contentSubject: "SalesmanPro Outreach Test",
        contentBody: `Hello! This is a verified test communication from ${auth.companyName} via SalesmanPro ${testChannel} gateway. Delivery confirmed!`,
        userId: auth.userId,
      });

      return formatResponse(
        result.success,
        result,
        result.success ? "Test ping dispatched successfully!" : (result.error || "Test ping failed"),
        result.success ? 200 : 422
      );
    }

    // Handle SMS Configuration Update
    if (!senderId || !senderId.trim()) {
      return formatResponse(false, null, "Sender ID / Shortcode is required", 400);
    }

    const updateData: any = {
      senderId: senderId.trim(),
      partnerId: partnerId ? partnerId.trim() : null,
      isActive: true,
      isDefault: true,
    };

    if (apiKey && apiKey.trim()) {
      const encrypted = encrypt(apiKey.trim());
      updateData.apiKeyEncrypted = encrypted.value;
      updateData.apiKeyIv = encrypted.iv;
      updateData.apiKeyTag = encrypted.tag;
    }

    const existing = await prisma.smsConfiguration.findFirst({
      where: { companyId: auth.companyId, provider },
    });

    let saved;
    if (existing) {
      saved = await prisma.smsConfiguration.update({
        where: { id: existing.id },
        data: updateData,
      });
    } else {
      saved = await prisma.smsConfiguration.create({
        data: {
          companyId: auth.companyId,
          provider,
          ...updateData,
        },
      });
    }

    return formatResponse(true, { id: saved.id, provider: saved.provider, senderId: saved.senderId }, "SMS configuration saved successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, error.message || "Failed to save communication settings", 500);
  }
}

