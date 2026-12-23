/**
 * app/api/admin/outreach/send-direct/route.ts
 *
 * Direct message dispatcher for Email, WhatsApp, and SMS.
 * Requires authenticated store admin session, validates consent, and records durable logs.
 */

import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { OutreachChannel } from "@/lib/outreach/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";

const sendDirectSchema = z.object({
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  leadId: objectIdSchema.optional().nullable(),
  recipient: z.string().trim().min(1, "Recipient is required"),
  recipientName: z.string().trim().optional(),
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]),
  contentSubject: z.string().optional(),
  contentBody: z.string().trim().min(1, "Message content is required"),
  headline: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaUrl: z.string().optional(),
  campaignId: objectIdSchema.optional().nullable(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const parsed = await parseJsonBody(req, sendDirectSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const {
        scope,
        leadId,
        recipient,
        recipientName,
        channel,
        contentSubject,
        contentBody,
        headline,
        ctaLabel,
        ctaUrl,
        campaignId,
        metadata,
      } = parsed.data;

      const scopeRes = resolveAuthorizedCrmScope({
        requestedScope: scope,
        userRole: context.user?.role,
        companyId,
      });
      if (scopeRes.forbidden) {
        return formatResponse(false, null, "Forbidden", 403);
      }

      const result = await CommunicationService.sendDirectMessage({
        companyId: scopeRes.effectiveCompanyId,
        crmScope: scopeRes.scope,
        leadId: leadId || undefined,
        recipient,
        recipientName,
        channel: channel as OutreachChannel,
        contentSubject,
        contentBody,
        headline,
        ctaLabel,
        ctaUrl,
        campaignId: campaignId || undefined,
        metadata,
        userId,
      });

      return formatResponse(
        result.success,
        result,
        result.success ? "Message dispatched successfully" : result.error || "Message delivery failed",
        result.success ? 200 : 422
      );
    } catch (error) {
      console.error("[outreach/send-direct] Error:", error);
      return formatResponse(false, null, "Communication dispatch failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage", "customers.edit"], companyRecords: { leadId: "lead", campaignId: "outreachCampaign" } }
);
