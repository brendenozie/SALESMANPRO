/**
 * app/api/admin/whatsapp/conversations/logs/route.ts
 *
 * Dedicated endpoint for conversation logs with full messages,
 * intent analysis, and audit tracking.
 */

import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { mapInboxConversation } from "@/lib/whatsapp/adminDto";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const status = searchParams.get("status") || "ALL";
      const search = searchParams.get("search") || "";

      const where: Record<string, unknown> = { companyId };
      if (status === "HANDOFF_REQUIRED" || status === "PENDING_HANDOFF") {
        where.OR = [{ humanHandoff: true }, { status: "WAITING_FOR_AGENT" }];
      } else if (status === "RESOLVED") {
        where.status = { in: ["RESOLVED", "CLOSED"] };
      } else if (status === "ARCHIVED") {
        where.status = "CLOSED";
      } else if (status === "ACTIVE") {
        where.status = { in: ["OPEN", "PENDING", "WAITING_FOR_CUSTOMER"] };
        where.humanHandoff = false;
      } else if (status !== "ALL") {
        where.status = status;
      }

      if (search) {
        where.AND = [
          {
            OR: [
              { phoneNumber: { contains: search, mode: "insensitive" } },
              { customerName: { contains: search, mode: "insensitive" } },
              { waId: { contains: search, mode: "insensitive" } },
              { aiIntent: { contains: search, mode: "insensitive" } },
            ],
          },
        ];
      }

      const conversations = await prisma.whatsAppConversation.findMany({
        where,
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
            take: 100,
            orderBy: { createdAt: "desc" },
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
        orderBy: { lastMessageAt: "desc" },
        take: 100,
      });

      return formatResponse(
        true,
        conversations.map(mapInboxConversation),
        "Fetched conversation logs successfully",
        200
      );
    } catch (error) {
      console.error("[WHATSAPP_CONVERSATION_LOGS_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch conversation logs", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage", "customers.edit"] }
);
