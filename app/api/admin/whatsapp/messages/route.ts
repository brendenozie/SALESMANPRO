import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { mapSender } from "@/lib/whatsapp/adminDto";
import { sendAdminWhatsAppReply } from "@/lib/whatsapp/outbound";
import { enforceWhatsAppAi } from "@/lib/subscriptions/enforce-limits";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const sendMessageSchema = z.object({
  conversationId: objectIdSchema,
  text: z.string().trim().optional(),
  message: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const conversationId = searchParams.get("conversationId");

      if (!conversationId || !isValidObjectId(conversationId)) {
        return formatResponse(false, null, "Valid Conversation ID is required", 400);
      }

      const conversation = await prisma.whatsAppConversation.findFirst({
        where: { id: conversationId, companyId },
        select: { id: true },
      });
      if (!conversation) {
        return formatResponse(false, null, "Conversation not found", 404);
      }

      const messages = await prisma.whatsAppMessage.findMany({
        where: { conversationId, companyId },
        orderBy: { createdAt: "asc" },
        take: 200,
      });

      const formatted = messages.map((m) => ({
        id: m.id,
        sender: mapSender(m.senderType, m.isAI),
        text: m.text || "",
        timestamp: m.createdAt.toISOString(),
        status: m.status,
        direction: m.direction,
        type: m.type,
      }));

      return formatResponse(true, formatted, "Messages fetched successfully", 200);
    } catch (error) {
      console.error("[WHATSAPP_MESSAGES_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch messages", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage", "customers.edit"], companyRecords: { conversationId: "whatsAppConversation" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      // --- Subscription Plan Enforcement: WhatsApp AI Feature Gate ---
      const waCheck = await enforceWhatsAppAi(companyId);
      if (!waCheck.allowed) {
        return formatResponse(false, { upgradeRequired: waCheck.upgradeRequired }, waCheck.message, 403);
      }

      const parsed = await parseJsonBody(req, sendMessageSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const conversationId = parsed.data.conversationId;
      const text = parsed.data.text || parsed.data.message;

      if (!text) {
        return formatResponse(false, null, "Missing required message dispatch fields", 400);
      }

      const outbound = await sendAdminWhatsAppReply({
        companyId,
        conversationId,
        text,
        pauseAi: true,
      });

      return formatResponse(true, outbound, "Message dispatched successfully", 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "Conversation not found") {
        return formatResponse(false, null, "Conversation not found", 404);
      }
      console.error("[WHATSAPP_MESSAGES_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to send WhatsApp message", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { conversationId: "whatsAppConversation" } }
);
