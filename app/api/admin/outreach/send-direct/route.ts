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

const sendDirectSchema = z.object({
  leadId: objectIdSchema.optional().nullable(),
  recipient: z.string().trim().min(1, "Recipient is required"),
  recipientName: z.string().trim().optional(),
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]),
  contentSubject: z.string().optional(),
  contentBody: z.string().trim().min(1, "Message content is required"),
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
      if ("error" in parsed) {
        return parsed.error;
      }

      const {
        leadId,
        recipient,
        recipientName,
        channel,
        contentSubject,
        contentBody,
        campaignId,
        metadata,
      } = parsed.data;

      const result = await CommunicationService.sendDirectMessage({
        companyId,
        leadId: leadId || undefined,
        recipient,
        recipientName,
        channel: channel as OutreachChannel,
        contentSubject,
        contentBody,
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
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
