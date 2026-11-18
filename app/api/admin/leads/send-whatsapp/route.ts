import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { CommunicationService } from "@/lib/outreach/communicationService";
import { cacheDel } from "@/lib/cache";

const sendWhatsAppSchema = z.object({
  leadId: objectIdSchema,
  scriptVersion: z.string().trim().optional(),
  customMessage: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, sendWhatsAppSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { leadId, scriptVersion, customMessage } = parsed.data;

      const lead = await prisma.lead.findFirst({
        where: { id: leadId, companyId },
      });

      if (!lead) {
        return formatResponse(false, null, "Lead not found or unauthorized", 404);
      }

      let messageText = customMessage;

      if (!messageText) {
        const contactName = lead.name || "there";
        const businessName = lead.businessType ? `for ${lead.businessType}` : "for your business";

        if (scriptVersion === "A") {
          messageText = `Hi ${contactName}! I was just checking out your business ${businessName}. We've helped several shops automate their WhatsApp & M-Pesa checkouts with a full storefront in 5 mins. Mind if I send over a quick 1-min demo?`;
        } else if (scriptVersion === "B") {
          messageText = `Hello ${contactName}, quick question! Are you currently using an online store link to manage customer orders & M-Pesa receipts, or doing it manually via WhatsApp?`;
        } else {
          messageText = `Hey ${contactName}, just following up! Let me know if you'd like to check out how our automated store platform works.`;
        }
      }

      const res = await CommunicationService.sendDirectMessage({
        leadId: lead.id,
        recipient: lead.phone,
        recipientName: lead.name || undefined,
        channel: "WHATSAPP",
        contentBody: messageText,
        metadata: { scriptVersion: scriptVersion || "A" },
        companyId,
      });

      if (!res.success) {
        return formatResponse(false, null, res.error || "Failed to send WhatsApp message", 400);
      }

      try {
        await cacheDel(`tenant:${companyId}:leads:*`);
        await cacheDel(`admin:leads:*`);
      } catch (e) {
        // silent
      }

      return formatResponse(true, { messageId: res.providerMessageId, channel: "WHATSAPP", logId: res.logId }, "WhatsApp sent successfully", 200);
    } catch (error: any) {
      console.error("[SendWhatsApp API Error]:", error);
      return formatResponse(false, null, "Internal Server Error", error?.statusCode || 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
