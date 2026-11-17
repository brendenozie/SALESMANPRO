import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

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
        return formatResponse(false, null, "Valid message ID is required", 400);
      }

      await prisma.whatsAppMessage.deleteMany({
        where: { id, companyId },
      });

      return formatResponse(true, { id }, "Message deleted", 200);
    } catch (error) {
      console.error("[WHATSAPP_MESSAGE_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete message", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
