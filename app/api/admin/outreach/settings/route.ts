/**
 * app/api/admin/outreach/settings/route.ts
 *
 * Multi-Channel Communication Settings & Provider Health Inspection API.
 * Aggregates status across Email, WhatsApp Business, and SMS gateways,
 * supports encrypted SMS credential updates and test pings.
 */

import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { encrypt } from "@/lib/crypto";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { OutreachChannel } from "@/lib/outreach/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const [company, emailConfig, whatsappAccount, smsConfig] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
        prisma.emailConfiguration.findFirst({
          where: { companyId, scope: "STORE" },
        }),
        prisma.whatsAppAccount.findFirst({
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
        }),
        prisma.smsConfiguration.findFirst({
          where: { companyId, isActive: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        }),
      ]);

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
            displayName: whatsappAccount?.displayName || company?.name || "Our Store",
            status:
              whatsappAccount?.status ||
              (process.env.WHATSAPP_ACCESS_TOKEN ? "PLATFORM_CONNECTED" : "NOT_CONFIGURED"),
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
    } catch (error) {
      console.error("[outreach/settings] GET Error:", error);
      return formatResponse(false, null, "Failed to retrieve communication settings", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const raw_body = await req.json().catch(() => ({}));
      const parsed_body = portalPayloadSchema.safeParse(raw_body);
      if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
      const body = parsed_body.data as any;
      const { action, provider = "TEXTSMS", senderId, partnerId, apiKey, testRecipient, testChannel } = body;

      if (action === "test_ping") {
        if (!testRecipient || !testChannel) {
          return formatResponse(false, null, "testRecipient and testChannel are required for test ping", 400);
        }

        const company = await prisma.company.findUnique({
          where: { id: companyId },
          select: { name: true },
        });

        const result = await CommunicationService.sendDirectMessage({
          companyId,
          recipient: String(testRecipient).trim(),
          recipientName: "Test Recipient",
          channel: testChannel as OutreachChannel,
          contentSubject: "SalesmanPro Outreach Test",
          contentBody: `Hello! This is a verified test communication from ${company?.name || "Our Store"} via SalesmanPro ${testChannel} gateway. Delivery confirmed!`,
          userId,
        });

        return formatResponse(
          result.success,
          result,
          result.success ? "Test ping dispatched successfully!" : result.error || "Test ping failed",
          result.success ? 200 : 422
        );
      }

      if (!senderId || !String(senderId).trim()) {
        return formatResponse(false, null, "Sender ID / Shortcode is required", 400);
      }

      const updateData: any = {
        senderId: String(senderId).trim(),
        partnerId: partnerId ? String(partnerId).trim() : null,
        isActive: true,
        isDefault: true,
      };

      if (apiKey && String(apiKey).trim()) {
        const encrypted = encrypt(String(apiKey).trim());
        updateData.apiKeyEncrypted = encrypted.value;
        updateData.apiKeyIv = encrypted.iv;
        updateData.apiKeyTag = encrypted.tag;
      }

      const existing = await prisma.smsConfiguration.findFirst({
        where: { companyId, provider },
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
            companyId,
            provider,
            ...updateData,
          },
        });
      }

      return formatResponse(
        true,
        { id: saved.id, provider: saved.provider, senderId: saved.senderId },
        "SMS configuration saved successfully",
        200
      );
    } catch (error) {
      console.error("[outreach/settings] POST Error:", error);
      return formatResponse(false, null, "Failed to save communication settings", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
