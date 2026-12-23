import { cacheDel } from "@/lib/cache";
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
        return formatResponse(false, null, "Valid template ID is required", 400);
      }

      await prisma.whatsAppTemplate.deleteMany({
        where: {
          id,
          companyId,
        },
      });

      try {
        await cacheDel(`admin:whatsapp:templates:${companyId}`);
      } catch {}

      return formatResponse(true, { id }, "Template deleted successfully", 200);
    } catch (error) {
      console.error("[WHATSAPP_TEMPLATE_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete template", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"], companyRecords: { id: "whatsAppTemplate" } }
);
