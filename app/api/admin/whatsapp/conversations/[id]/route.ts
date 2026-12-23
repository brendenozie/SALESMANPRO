import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { mapInboxConversation } from "@/lib/whatsapp/adminDto";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";

const patchConversationSchema = z.object({
  aiHandled: z.boolean().optional(),
  status: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid conversation ID is required", 400);
      }

      const conversation = await prisma.whatsAppConversation.findFirst({
        where: { id, companyId },
        include: {
          WhatsAppContact: {
            select: {
              id: true,
              name: true,
              profileName: true,
              phoneNumber: true,
            },
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 200,
            select: {
              id: true,
              text: true,
              type: true,
              direction: true,
              senderType: true,
              isAI: true,
              status: true,
              createdAt: true,
            },
          },
          _count: { select: { messages: true } },
        },
      });

      if (!conversation) {
        return formatResponse(false, null, "Conversation not found", 404);
      }

      return formatResponse(true, mapInboxConversation(conversation), "Conversation loaded", 200);
    } catch (error) {
      console.error("[WHATSAPP_CONVERSATION_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to load conversation", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage", "customers.edit"], companyRecords: { id: "whatsAppConversation" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid conversation ID is required", 400);
      }

      const parsed = await parseJsonBody(req, patchConversationSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const existing = await prisma.whatsAppConversation.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Conversation not found", 404);
      }

      const { aiHandled, status } = parsed.data;
      const data: Record<string, unknown> = {};

      if (typeof aiHandled === "boolean") {
        data.mode = aiHandled ? "AI" : "HUMAN";
        data.humanHandoff = !aiHandled;
        data.aiPaused = !aiHandled;
        data.status = aiHandled ? "OPEN" : "WAITING_FOR_AGENT";
      }

      if (status === "RESOLVED" || status === "CLOSED") {
        data.status = status === "CLOSED" ? "CLOSED" : "RESOLVED";
        data.closedAt = new Date();
      } else if (status === "ACTIVE") {
        data.status = "OPEN";
        data.closedAt = null;
      } else if (status === "ARCHIVED") {
        data.status = "CLOSED";
        data.closedAt = new Date();
      } else if (status === "HANDOFF_REQUIRED") {
        data.status = "WAITING_FOR_AGENT";
        data.mode = "HUMAN";
        data.humanHandoff = true;
        data.aiPaused = true;
      }

      const updated = await prisma.whatsAppConversation.update({
        where: { id },
        data,
      });

      return formatResponse(true, updated, "Conversation updated", 200);
    } catch (error) {
      console.error("[WHATSAPP_CONVERSATION_PATCH_ERROR]", error);
      return formatResponse(false, null, "Failed to update conversation", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "whatsAppConversation" } }
);

export const DELETE = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid conversation ID is required", 400);
      }

      await prisma.whatsAppConversation.deleteMany({
        where: { id, companyId },
      });

      return formatResponse(true, { id }, "Conversation deleted", 200);
    } catch (error) {
      console.error("[WHATSAPP_CONVERSATION_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete conversation", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "whatsAppConversation" } }
);
