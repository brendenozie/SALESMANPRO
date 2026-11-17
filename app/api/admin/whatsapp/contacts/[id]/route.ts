import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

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
        return formatResponse(false, null, "Valid contact ID is required", 400);
      }

      const contact = await prisma.whatsAppContact.findFirst({
        where: { id, companyId },
        include: {
          conversations: {
            orderBy: { lastMessageAt: "desc" },
            take: 10,
            select: {
              id: true,
              status: true,
              humanHandoff: true,
              lastMessageAt: true,
              aiIntent: true,
            },
          },
        },
      });

      if (!contact) {
        return formatResponse(false, null, "Contact not found", 404);
      }

      return formatResponse(true, contact, "Contact loaded", 200);
    } catch (error) {
      console.error("[WHATSAPP_CONTACT_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to load contact", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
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
        return formatResponse(false, null, "Valid contact ID is required", 400);
      }

      await prisma.whatsAppContact.deleteMany({
        where: { id, companyId },
      });

      return formatResponse(true, { id }, "Contact deleted", 200);
    } catch (error) {
      console.error("[WHATSAPP_CONTACT_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete contact", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
